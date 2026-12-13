-- 0002: real brand directory fields, authorised feed sources, AR overlay images

ALTER TABLE brands ADD COLUMN segment TEXT;            -- e.g. "Ethnic wear", "Menswear"
ALTER TABLE brands ADD COLUMN origin TEXT;             -- "Indian" | "International, sold in India"

-- Transparent garment cut-out used by the live AR camera (only products that have one support AR).
ALTER TABLE products ADD COLUMN ar_overlay_src TEXT;

-- Hosts from which feed-authorised product images may be shown (via /img proxy). Comma list.
ALTER TABLE retailers ADD COLUMN image_domains TEXT NOT NULL DEFAULT '';

-- Authorised product feeds (affiliate network / brand CSV exports) fetched on a schedule.
CREATE TABLE feed_sources (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT NOT NULL,
  retailer_id     INTEGER NOT NULL REFERENCES retailers(id) ON DELETE CASCADE,
  url             TEXT NOT NULL CHECK (url LIKE 'https://%'),
  format          TEXT NOT NULL DEFAULT 'csv' CHECK (format IN ('csv')),
  mapping         TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(mapping)),  -- {"our_column": "feed column"}
  defaults        TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(defaults)), -- {"gender":"women","data_source":"feed"}
  every_hours     INTEGER NOT NULL DEFAULT 24 CHECK (every_hours BETWEEN 1 AND 168),
  max_rows        INTEGER NOT NULL DEFAULT 500 CHECK (max_rows BETWEEN 1 AND 2000),
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  last_run_at     TEXT,
  last_status     TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Category taxonomy is real (not demo) — needed by feed imports.
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('t-shirts', 'T-shirts', 'top', 0);
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('shirts', 'Shirts', 'top', 1);
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('tops', 'Tops', 'top', 2);
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('hoodies', 'Hoodies', 'top', 3);
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('jeans', 'Jeans', 'bottom', 4);
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('trousers', 'Trousers', 'bottom', 5);
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('skirts', 'Skirts', 'bottom', 6);
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('dresses', 'Dresses', 'onepiece', 7);
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('ethnic-wear', 'Ethnic Wear', 'onepiece', 8);
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('jackets', 'Jackets', 'outerwear', 9);
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('formal-wear', 'Formal Wear', 'outerwear', 10);
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('sportswear', 'Sportswear', 'top', 11);
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('casual-wear', 'Casual Wear', 'top', 12);
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('shoes', 'Shoes', 'footwear', 13);
INSERT OR IGNORE INTO categories (slug, name, slot, sort_order) VALUES ('accessories', 'Accessories', 'accessory', 14);
