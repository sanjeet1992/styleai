-- StyleAI initial schema (Cloudflare D1 / SQLite)
-- Conventions: timestamps are ISO-8601 UTC TEXT; money is integer paise (INR minor units);
-- user-owned rows cascade on user delete; analytics rows keep data but drop the user link.
-- D1 enforces foreign keys by default.

-- ───────────── Users & auth ─────────────
CREATE TABLE users (
  id            TEXT PRIMARY KEY,                       -- UUID
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,                          -- pbkdf2$sha256$iter$salt$hash
  name          TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_login_at TEXT
);

CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,                         -- SHA-256 of the session token (token never stored)
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL,
  user_agent  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

CREATE TABLE admin_users (
  user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK (role IN ('admin','editor')),
  granted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE user_profiles (
  user_id      TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT CHECK (display_name IS NULL OR length(display_name) <= 80),
  city         TEXT CHECK (city IS NULL OR length(city) <= 80),
  country      TEXT NOT NULL DEFAULT 'IN' CHECK (length(country) = 2),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE user_preferences (
  user_id               TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  gender_pref           TEXT NOT NULL DEFAULT 'all' CHECK (gender_pref IN ('men','women','unisex','all')),
  favorite_brands       TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(favorite_brands)),
  favorite_colors       TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(favorite_colors)),
  styles                TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(styles)),
  budget_max_paise      INTEGER CHECK (budget_max_paise IS NULL OR budget_max_paise > 0),
  photo_retention_hours INTEGER NOT NULL DEFAULT 24 CHECK (photo_retention_hours BETWEEN 1 AND 168),
  personalization       INTEGER NOT NULL DEFAULT 1 CHECK (personalization IN (0,1)),
  marketing_emails      INTEGER NOT NULL DEFAULT 0 CHECK (marketing_emails IN (0,1)),
  updated_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE user_measurements (
  user_id         TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  height_cm       REAL CHECK (height_cm IS NULL OR height_cm BETWEEN 80 AND 250),
  chest_cm        REAL CHECK (chest_cm IS NULL OR chest_cm BETWEEN 50 AND 200),
  waist_cm        REAL CHECK (waist_cm IS NULL OR waist_cm BETWEEN 40 AND 200),
  hip_cm          REAL CHECK (hip_cm IS NULL OR hip_cm BETWEEN 50 AND 220),
  shoulder_cm     REAL CHECK (shoulder_cm IS NULL OR shoulder_cm BETWEEN 25 AND 80),
  inseam_cm       REAL CHECK (inseam_cm IS NULL OR inseam_cm BETWEEN 40 AND 120),
  foot_length_cm  REAL CHECK (foot_length_cm IS NULL OR foot_length_cm BETWEEN 12 AND 35),
  fit_preference  TEXT NOT NULL DEFAULT 'regular' CHECK (fit_preference IN ('slim','regular','relaxed')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ───────────── Catalogue ─────────────
CREATE TABLE brands (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT NOT NULL UNIQUE CHECK (slug GLOB '[a-z0-9]*' AND slug NOT GLOB '*[^a-z0-9-]*'),
  name        TEXT NOT NULL,
  description TEXT,
  country     TEXT,
  website_url TEXT,
  logo_key    TEXT,
  is_featured INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0,1)),
  is_demo     INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE categories (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  slug       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  parent_id  INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  slot       TEXT NOT NULL DEFAULT 'top' CHECK (slot IN ('top','bottom','onepiece','outerwear','footwear','accessory')),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE retailers (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  slug            TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  website_url     TEXT,
  allowed_domains TEXT NOT NULL DEFAULT '',             -- comma list; redirects only to these hosts
  affiliate_network TEXT,
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  is_demo         INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE size_charts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_id    INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  gender      TEXT NOT NULL CHECK (gender IN ('men','women','unisex')),
  name        TEXT NOT NULL,
  unit        TEXT NOT NULL DEFAULT 'cm' CHECK (unit = 'cm'),
  chart_json  TEXT NOT NULL CHECK (json_valid(chart_json)),   -- [{size, chest:[min,max], waist:[..], ...}]
  is_demo     INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_size_charts_brand ON size_charts(brand_id, category_id, gender);

CREATE TABLE products (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  slug                TEXT NOT NULL UNIQUE,
  brand_id            INTEGER NOT NULL REFERENCES brands(id) ON DELETE RESTRICT,
  category_id         INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  retailer_id         INTEGER REFERENCES retailers(id) ON DELETE SET NULL,
  size_chart_id       INTEGER REFERENCES size_charts(id) ON DELETE SET NULL,
  gender              TEXT NOT NULL CHECK (gender IN ('men','women','unisex')),
  name                TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 160),
  description         TEXT,
  material            TEXT,
  fit_type            TEXT NOT NULL DEFAULT 'regular' CHECK (fit_type IN ('slim','regular','relaxed','oversized')),
  style_tags          TEXT NOT NULL DEFAULT '',          -- comma list: minimal,street,classic...
  occasion_tags       TEXT NOT NULL DEFAULT '',          -- comma list: casual,office,party,wedding...
  price_paise         INTEGER CHECK (price_paise IS NULL OR price_paise > 0),
  original_price_paise INTEGER CHECK (original_price_paise IS NULL OR original_price_paise > 0),
  currency            TEXT NOT NULL DEFAULT 'INR',
  availability        TEXT NOT NULL DEFAULT 'unknown' CHECK (availability IN ('in_stock','out_of_stock','unknown')),
  data_source         TEXT NOT NULL DEFAULT 'manual' CHECK (data_source IN ('demo','feed','api','manual')),
  is_demo             INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
  is_active           INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  popularity          INTEGER NOT NULL DEFAULT 0,
  last_synced_at      TEXT,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_products_gender_cat ON products(is_active, gender, category_id);
CREATE INDEX idx_products_brand ON products(brand_id);
CREATE INDEX idx_products_price ON products(price_paise);
CREATE INDEX idx_products_created ON products(created_at);
CREATE INDEX idx_products_popularity ON products(popularity DESC);

CREATE TABLE product_images (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  src         TEXT NOT NULL,                             -- /demo/... (public) or media/<r2-key>
  alt         TEXT NOT NULL,
  license     TEXT NOT NULL DEFAULT 'own' CHECK (license IN ('own','licensed','feed-authorized','generated-placeholder')),
  sort_order  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_product_images_product ON product_images(product_id, sort_order);

CREATE TABLE product_variants (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id   INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  color        TEXT NOT NULL,
  size         TEXT NOT NULL,
  sku          TEXT,
  availability TEXT NOT NULL DEFAULT 'unknown' CHECK (availability IN ('in_stock','out_of_stock','unknown')),
  UNIQUE (product_id, color, size)
);
CREATE INDEX idx_variants_color ON product_variants(color);
CREATE INDEX idx_variants_size ON product_variants(size);

CREATE TABLE affiliate_links (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id      INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  retailer_id     INTEGER NOT NULL REFERENCES retailers(id) ON DELETE CASCADE,
  url             TEXT NOT NULL CHECK (url LIKE 'https://%'),
  network         TEXT,
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  last_checked_at TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (product_id, retailer_id)
);

CREATE TABLE affiliate_clicks (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  affiliate_link_id INTEGER REFERENCES affiliate_links(id) ON DELETE SET NULL,
  product_id        INTEGER REFERENCES products(id) ON DELETE SET NULL,
  retailer_id       INTEGER REFERENCES retailers(id) ON DELETE SET NULL,
  user_id           TEXT REFERENCES users(id) ON DELETE SET NULL,
  ip_hash           TEXT,
  user_agent        TEXT,
  referrer          TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_clicks_created ON affiliate_clicks(created_at);
CREATE INDEX idx_clicks_product ON affiliate_clicks(product_id);
CREATE INDEX idx_clicks_retailer ON affiliate_clicks(retailer_id, created_at);

-- ───────────── User collections ─────────────
CREATE TABLE wishlists (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL DEFAULT 'My wishlist',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (user_id, name)
);

CREATE TABLE wishlist_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  wishlist_id INTEGER NOT NULL REFERENCES wishlists(id) ON DELETE CASCADE,
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (wishlist_id, product_id)
);

CREATE TABLE outfits (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  occasion   TEXT,
  source     TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','stylist')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_outfits_user ON outfits(user_id);

CREATE TABLE outfit_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  outfit_id  INTEGER NOT NULL REFERENCES outfits(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  slot       TEXT NOT NULL CHECK (slot IN ('top','bottom','onepiece','outerwear','footwear','accessory')),
  UNIQUE (outfit_id, slot)
);

-- ───────────── Virtual try-on (private data) ─────────────
CREATE TABLE user_photos (
  id           TEXT PRIMARY KEY,                       -- UUID; R2 key is never exposed to clients
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  r2_key       TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg','image/png','image/webp')),
  bytes        INTEGER NOT NULL CHECK (bytes > 0),
  consent_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_user_photos_user ON user_photos(user_id);
CREATE INDEX idx_user_photos_expires ON user_photos(expires_at);

CREATE TABLE tryon_jobs (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  photo_id     TEXT REFERENCES user_photos(id) ON DELETE SET NULL,
  product_id   INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  mode         TEXT NOT NULL DEFAULT 'photo' CHECK (mode IN ('photo','camera')),
  provider     TEXT NOT NULL,
  is_demo      INTEGER NOT NULL DEFAULT 1 CHECK (is_demo IN (0,1)),
  status       TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','succeeded','failed')),
  error        TEXT,
  attempts     INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  completed_at TEXT
);
CREATE INDEX idx_tryon_jobs_user ON tryon_jobs(user_id, created_at DESC);
CREATE INDEX idx_tryon_jobs_status ON tryon_jobs(status, created_at);

CREATE TABLE tryon_results (
  id           TEXT PRIMARY KEY,
  job_id       TEXT NOT NULL UNIQUE REFERENCES tryon_jobs(id) ON DELETE CASCADE,
  r2_key       TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  is_demo      INTEGER NOT NULL DEFAULT 1 CHECK (is_demo IN (0,1)),
  expires_at   TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_tryon_results_expires ON tryon_results(expires_at);

-- ───────────── Operations ─────────────
CREATE TABLE audit_logs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action        TEXT NOT NULL,
  entity        TEXT NOT NULL,
  entity_id     TEXT,
  details       TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(details)),
  ip_hash       TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_audit_created ON audit_logs(created_at);

CREATE TABLE error_logs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  source     TEXT NOT NULL,
  message    TEXT NOT NULL,
  request_id TEXT,
  path       TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_error_logs_created ON error_logs(created_at);

CREATE TABLE import_runs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  source      TEXT NOT NULL CHECK (source IN ('csv-manual','feed','api')),
  filename    TEXT,
  rows_total  INTEGER NOT NULL DEFAULT 0,
  rows_ok     INTEGER NOT NULL DEFAULT 0,
  rows_failed INTEGER NOT NULL DEFAULT 0,
  errors      TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(errors)),
  created_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE content_blocks (
  key        TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE contact_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  topic      TEXT NOT NULL,
  message    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','read','closed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE newsletter_subscribers (
  email      TEXT PRIMARY KEY COLLATE NOCASE,
  status     TEXT NOT NULL DEFAULT 'subscribed' CHECK (status IN ('subscribed','unsubscribed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

INSERT INTO content_blocks (key, title, body) VALUES
  ('home.hero', 'Dress for the life you actually live', 'Discover pieces from many brands in one place, try them on virtually, and buy directly from the retailer.'),
  ('home.announcement', 'Beta', 'StyleAI is in beta. Catalogue shown is demo data until retailer feeds are connected.');
