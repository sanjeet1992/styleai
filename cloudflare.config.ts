import { bindings, defineConfig } from "cf/config";

/**
 * Secret-like files were detected but not read or migrated: .dev.vars.example, .env.example. Only `secrets.required` entries are migrated.
 * @see https://developers.cloudflare.com/workers/configuration/secrets/
 */

/**
 * This migration needs manual work. Resolve every TODO in this file, then remove the error below.
 */
/**
 * TODO(@cloudflare): cf migrate: d1_databases.0: The options `migrations_dir` at `d1_databases.0` require manual migration.
 */
throw new Error("Migration incomplete. Resolve every cf migrate TODO in `cloudflare.config.ts`.");

export default defineConfig({
	worker: {
		name: "styleai-web",
		compatibilityDate: "2026-12-01",
		compatibilityFlags: [
			"nodejs_compat",
		],
		observability: {
			enabled: true,
		},
		env: {
			APP_ENV: bindings.text("development"),
			APP_URL: bindings.text("http://localhost:5173"),
			TRYON_PROVIDER: bindings.text("mock"),
			STYLIST_PROVIDER: bindings.text("rules"),
			PHOTO_RETENTION_HOURS: bindings.text("24"),
			TURNSTILE_SITE_KEY: bindings.text(""),
			DB: bindings.d1({
				name: "styleai-db",
				id: "00000000-0000-0000-0000-000000000000",
			}),
			MEDIA: bindings.r2({
				name: "styleai-media",
			}),
			PRIVATE_UPLOADS: bindings.r2({
				name: "styleai-private",
			}),
			TRYON_QUEUE: bindings.queue({
				name: "styleai-tryon",
			}),
			AI: bindings.ai({}),
			RATE_LIMITER: bindings.rateLimit({
				namespace: "1001",
				simple: {
					limit: 30,
					period: 60,
				},
			}),
		},
		/**
		 * TODO(@cloudflare): cf migrate: The options `migrations_dir` at `d1_databases.0` require manual migration.
		 */
	},
});
