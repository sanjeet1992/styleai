import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { appContext } from "./runtime";
import { SESSION_COOKIE, userFromToken, type SessionUser } from "./auth";

/** For Server Components / layouts. */
export async function currentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const ctx = appContext();
  return userFromToken(ctx.env.DB, jar.get(SESSION_COOKIE)?.value ?? null, ctx.now());
}

export async function requirePageUser(next: string): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export function db() {
  return appContext().env.DB;
}

/**
 * Every admin PAGE must call this itself. Layout guards are not enough: layouts and pages render
 * concurrently, so a page's data would be computed even when its layout redirects.
 */
export async function requirePageStaff(next: string, minRole: "editor" | "admin" = "editor"): Promise<SessionUser> {
  const user = await requirePageUser(next);
  const ok = minRole === "editor" ? user.role !== "user" : user.role === "admin";
  if (!ok) notFound();
  return user;
}
