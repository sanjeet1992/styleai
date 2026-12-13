import { assertSameOrigin, json, parseBody } from "../http";
import { clearSessionCookie, isSecure, requireUser } from "../auth";
import { audit } from "../audit";
import { deleteAllUserMedia } from "../tryon";
import { measurementsSchema, profileSchema } from "../validation";
import type { AppContext } from "../types";
import type { Handler } from "../route";

export async function loadAccount(ctx: AppContext, userId: string) {
  const db = ctx.env.DB;
  const [profile, prefs, measurements, photoCount] = await Promise.all([
    db.prepare("SELECT display_name, city, country FROM user_profiles WHERE user_id = ?").bind(userId).first<{ display_name: string | null; city: string | null; country: string }>(),
    db.prepare("SELECT * FROM user_preferences WHERE user_id = ?").bind(userId).first<Record<string, unknown>>(),
    db.prepare("SELECT * FROM user_measurements WHERE user_id = ?").bind(userId).first<Record<string, unknown>>(),
    db.prepare("SELECT COUNT(*) AS n FROM user_photos WHERE user_id = ?").bind(userId).first<{ n: number }>(),
  ]);
  const parse = (v: unknown) => {
    try {
      return JSON.parse(String(v ?? "[]")) as string[];
    } catch {
      return [];
    }
  };
  return {
    profile: profile ?? { display_name: null, city: null, country: "IN" },
    preferences: prefs
      ? {
          gender_pref: prefs.gender_pref as string,
          favorite_brands: parse(prefs.favorite_brands),
          favorite_colors: parse(prefs.favorite_colors),
          styles: parse(prefs.styles),
          budget_max_rupees: prefs.budget_max_paise ? Number(prefs.budget_max_paise) / 100 : null,
          photo_retention_hours: Number(prefs.photo_retention_hours),
          personalization: prefs.personalization === 1,
          marketing_emails: prefs.marketing_emails === 1,
        }
      : null,
    measurements,
    storedPhotos: photoCount?.n ?? 0,
  };
}

export const getAccount: Handler = async (req, ctx) => {
  const user = await requireUser(req, ctx);
  return json({ user, ...(await loadAccount(ctx, user.id)) });
};

export const updateProfile: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const user = await requireUser(req, ctx);
  const b = await parseBody(req, profileSchema);
  const now = ctx.now().toISOString();
  const db = ctx.env.DB;
  await db.batch([
    db.prepare(
      `INSERT INTO user_profiles (user_id, display_name, city, country, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET display_name=excluded.display_name, city=excluded.city, country=excluded.country, updated_at=excluded.updated_at`,
    ).bind(user.id, b.display_name ?? null, b.city ?? null, b.country, now),
    db.prepare(
      `INSERT INTO user_preferences (user_id, gender_pref, favorite_brands, favorite_colors, styles, budget_max_paise, photo_retention_hours, personalization, marketing_emails, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET gender_pref=excluded.gender_pref, favorite_brands=excluded.favorite_brands, favorite_colors=excluded.favorite_colors,
         styles=excluded.styles, budget_max_paise=excluded.budget_max_paise, photo_retention_hours=excluded.photo_retention_hours,
         personalization=excluded.personalization, marketing_emails=excluded.marketing_emails, updated_at=excluded.updated_at`,
    ).bind(
      user.id,
      b.gender_pref,
      JSON.stringify(b.favorite_brands),
      JSON.stringify(b.favorite_colors),
      JSON.stringify(b.styles),
      b.budget_max_rupees ? b.budget_max_rupees * 100 : null,
      b.photo_retention_hours,
      b.personalization ? 1 : 0,
      b.marketing_emails ? 1 : 0,
      now,
    ),
  ]);
  return json({ ok: true });
};

export const updateMeasurements: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const user = await requireUser(req, ctx);
  const m = await parseBody(req, measurementsSchema);
  await ctx.env.DB.prepare(
    `INSERT INTO user_measurements (user_id, height_cm, chest_cm, waist_cm, hip_cm, shoulder_cm, inseam_cm, foot_length_cm, fit_preference, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET height_cm=excluded.height_cm, chest_cm=excluded.chest_cm, waist_cm=excluded.waist_cm, hip_cm=excluded.hip_cm,
       shoulder_cm=excluded.shoulder_cm, inseam_cm=excluded.inseam_cm, foot_length_cm=excluded.foot_length_cm, fit_preference=excluded.fit_preference, updated_at=excluded.updated_at`,
  )
    .bind(user.id, m.height_cm, m.chest_cm, m.waist_cm, m.hip_cm, m.shoulder_cm, m.inseam_cm, m.foot_length_cm, m.fit_preference, ctx.now().toISOString())
    .run();
  return json({ ok: true, measurements: m });
};

export const deleteMyPhotos: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const user = await requireUser(req, ctx);
  const removed = await deleteAllUserMedia(ctx, user.id);
  await audit(req, ctx, user.id, "user.photos.delete_all", "user", user.id, { removed });
  return json({ ok: true, removed });
};

export const deleteAccount: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const user = await requireUser(req, ctx);
  // 1) Private media in R2 first (rows alone would orphan files), 2) cascade-delete all user rows.
  await deleteAllUserMedia(ctx, user.id);
  await audit(req, ctx, null, "user.delete", "user", user.id);
  await ctx.env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id).run();
  return json({ ok: true }, { headers: { "set-cookie": clearSessionCookie(isSecure(ctx)) } });
};
