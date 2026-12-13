import { cookies } from "next/headers";
import { redirect } from "next/navigation";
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
