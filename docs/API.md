# API reference

All JSON. Errors share one shape:

```json
{ "error": { "code": "validation_failed", "message": "Please check the highlighted fields.", "details": { "fields": { "email": "Enter a valid email" } } } }
```

Auth = `styleai_session` HttpOnly cookie. All cookie-authenticated **mutations** must be same-origin (Origin/Referer checked) → `403 bad_origin` otherwise. Rate-limited buckets return `429 rate_limited`.

## Auth
| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/api/auth/register` | `{name, email, password, acceptTerms: true, turnstileToken?}` | 201 + cookie. 409 `email_taken`. Password ≥10 chars, letter + digit |
| POST | `/api/auth/login` | `{email, password, turnstileToken?}` | 200 + cookie. 401 `invalid_credentials` (same response for unknown email) |
| POST | `/api/auth/logout` | – | deletes session server-side |
| GET | `/api/auth/me` | – | `{user: {id,email,name,role} \| null}` |

## Account (login required)
| Method | Path | Body |
|---|---|---|
| GET | `/api/account` | – → profile, preferences, measurements, storedPhotos |
| PUT | `/api/account/profile` | `{display_name, city, country, gender_pref, favorite_brands[], favorite_colors[], styles[], budget_max_rupees, photo_retention_hours (1–168), personalization, marketing_emails}` |
| PUT | `/api/account/measurements` | `{height_cm, chest_cm, waist_cm, hip_cm, shoulder_cm, inseam_cm, foot_length_cm, fit_preference}` (cm, nullable, range-checked) |
| DELETE | `/api/account/photos` | deletes every photo + result (R2 + rows) |
| DELETE | `/api/account` | deletes R2 media, then cascades all user rows; clears cookie |

## Catalogue (public, cacheable 60s/300s)
| Method | Path | Query |
|---|---|---|
| GET | `/api/products` | `q, gender (men→includes unisex), category, brand, size, color, style, occasion, minPrice, maxPrice (₹), sort (popular\|newest\|price_asc\|price_desc), page, pageSize ≤60` → `{items, total, page, pageSize}` |
| GET | `/api/products/:slug` | → `{product}` incl. images, variants, active affiliate links |
| GET | `/api/brands`, `/api/brands/:slug`, `/api/categories` | |

## Collections (login required)
| Method | Path | Body |
|---|---|---|
| GET/POST | `/api/wishlist` | POST `{productId}` (idempotent) |
| DELETE | `/api/wishlist/:productId` | |
| GET/POST | `/api/outfits` | POST `{name, occasion?, source: manual\|stylist, items: [{productId, slot}]}` one item per slot, ≤6 |
| DELETE | `/api/outfits/:id` | owner only |

## AI & sizing
| Method | Path | Body / result |
|---|---|---|
| POST | `/api/stylist` | `{occasion, gender, budgetRupees, style?, colors[], brands[]}` → `{outfits:[{title, items, total_paise, note}], engine:{narrator, aiConnected}, demo}` |
| POST | `/api/size` | `{productId, measurements?}` (uses saved measurements when logged in) → `{status: ok\|insufficient_data\|out_of_range\|no_chart, size, alternative, confidence, explanation[], limitations[], chartIsDemo}` |
| POST | `/api/uploads` | multipart `photo` (JPEG/PNG/WebP by magic bytes, ≤8 MB), `consent=true` → `{id, expiresAt}` (login) |
| POST | `/api/tryon` | `{photoId, productId}` → 202 `{id, status, provider, isDemo}` |
| GET | `/api/tryon` | last 20 jobs |
| GET / DELETE | `/api/tryon/:id` | status / delete job + result + source photo |
| GET | `/api/tryon/:id/result[?download=1]` | image bytes, owner only, `private, no-store`, sandbox CSP |

## Affiliate & misc
| Method | Path | Notes |
|---|---|---|
| GET | `/go/:linkId` | logs click (hashed IP), 302 to allow-listed retailer URL; 404 unknown, 409 blocked host |
| GET | `/media/catalog/...` | catalogue images from R2 `MEDIA` |
| POST | `/api/contact` | `{name, email, topic, message, turnstileToken?}` |
| POST | `/api/newsletter` | `{email}` |

## Admin (`editor` or `admin`; some sections admin-only)
| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/overview` | stats + 30-day affiliate report |
| GET/POST | `/api/admin/:resource` | list (`q`, `page`) / create. Resources: products, brands, categories, retailers*, affiliate_links*, size_charts, content, users*, messages, tryon_jobs*, errors*, audit*, imports (*admin only) |
| GET/PATCH/DELETE | `/api/admin/:resource/:id` | DELETE requires `admin`. Unknown fields rejected (strict schema) |
| POST | `/api/admin/users/:id/role` | `{role: admin\|editor\|none}` (not self) |
| POST | `/api/admin/import` | multipart `file` (CSV ≤2 MB, ≤2,000 rows), `authorized=on` → `{total, ok, failed, errors[]}` |
