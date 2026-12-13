import { clientIp } from "./http";
import { hashIp } from "./crypto";
import type { AppContext } from "./types";

export async function audit(
  req: Request,
  ctx: AppContext,
  actorUserId: string | null,
  action: string,
  entity: string,
  entityId: string | number | null,
  details: Record<string, unknown> = {},
): Promise<void> {
  try {
    await ctx.env.DB.prepare(
      "INSERT INTO audit_logs (actor_user_id, action, entity, entity_id, details, ip_hash) VALUES (?, ?, ?, ?, ?, ?)",
    )
      .bind(actorUserId, action, entity, entityId == null ? null : String(entityId), JSON.stringify(details), await hashIp(clientIp(req), ctx.env.IP_HASH_SALT))
      .run();
  } catch (e) {
    console.error("[audit] failed", e);
  }
}

export async function logError(ctx: AppContext, source: string, err: unknown, path?: string): Promise<void> {
  const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  console.error(`[${source}]`, message);
  try {
    await ctx.env.DB.prepare("INSERT INTO error_logs (source, message, path) VALUES (?, ?, ?)")
      .bind(source, message.slice(0, 1000), path ?? null)
      .run();
  } catch {
    /* logging must never throw */
  }
}
