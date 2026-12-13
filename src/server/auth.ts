import { ApiError } from "./http";
import { randomToken, sha256Hex } from "./crypto";
import type { AppContext, Db } from "./types";

export const SESSION_COOKIE = "styleai_session";
const SESSION_DAYS = 30;

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin" | "editor";
}

export async function createSession(
  ctx: AppContext,
  userId: string,
  userAgent: string | null,
): Promise<{ token: string; expires: Date }> {
  const token = randomToken(32);
  const expires = new Date(ctx.now().getTime() + SESSION_DAYS * 86_400_000);
  await ctx.env.DB.prepare("INSERT INTO sessions (id, user_id, expires_at, user_agent) VALUES (?, ?, ?, ?)")
    .bind(await sha256Hex(token), userId, expires.toISOString(), userAgent?.slice(0, 200) ?? null)
    .run();
  return { token, expires };
}

export function sessionCookie(token: string, expires: Date, secure: boolean): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    secure ? "Secure" : "",
    `Expires=${expires.toUTCString()}`,
  ]
    .filter(Boolean)
    .join("; ");
}

export function clearSessionCookie(secure: boolean): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax;${secure ? " Secure;" : ""} Max-Age=0`;
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=") || null;
  }
  return null;
}

export async function userFromToken(db: Db, token: string | null, now: Date): Promise<SessionUser | null> {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.name, a.role AS admin_role
         FROM sessions s JOIN users u ON u.id = s.user_id
         LEFT JOIN admin_users a ON a.user_id = u.id
        WHERE s.id = ? AND s.expires_at > ? AND u.status = 'active'`,
    )
    .bind(await sha256Hex(token), now.toISOString())
    .first<{ id: string; email: string; name: string; admin_role: "admin" | "editor" | null }>();
  if (!row) return null;
  return { id: row.id, email: row.email, name: row.name, role: row.admin_role ?? "user" };
}

export async function getUser(req: Request, ctx: AppContext): Promise<SessionUser | null> {
  return userFromToken(ctx.env.DB, readCookie(req.headers.get("cookie"), SESSION_COOKIE), ctx.now());
}

export async function requireUser(req: Request, ctx: AppContext): Promise<SessionUser> {
  const user = await getUser(req, ctx);
  if (!user) throw new ApiError(401, "unauthenticated", "Please log in to continue.");
  return user;
}

export async function requireAdmin(req: Request, ctx: AppContext, minRole: "editor" | "admin" = "editor"): Promise<SessionUser> {
  const user = await requireUser(req, ctx);
  const ok = minRole === "editor" ? user.role === "admin" || user.role === "editor" : user.role === "admin";
  if (!ok) throw new ApiError(403, "forbidden", "You do not have access to this area.");
  return user;
}

export async function destroySession(db: Db, token: string | null): Promise<void> {
  if (!token) return;
  await db.prepare("DELETE FROM sessions WHERE id = ?").bind(await sha256Hex(token)).run();
}

export function isSecure(ctx: AppContext): boolean {
  return ctx.env.APP_ENV === "production" || (ctx.env.APP_URL ?? "").startsWith("https://");
}
