/**
 * The ONLY file that touches the Cloudflare runtime module. Everything else receives
 * an AppContext, so business logic stays portable and unit-testable in plain Node.
 */
import { env, waitUntil } from "cloudflare:workers";
import { makeRoute } from "./route";
import type { AppContext, AppEnv } from "./types";

export function appContext(): AppContext {
  return {
    env: env as unknown as AppEnv,
    now: () => new Date(),
    waitUntil: (p) => waitUntil(p),
  };
}

export const route = makeRoute(appContext);
