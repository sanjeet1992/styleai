import { errorResponse } from "./http";
import type { AppContext } from "./types";

export type Params = Record<string, string>;
export type Handler = (req: Request, ctx: AppContext, params: Params) => Promise<Response>;

/**
 * Adapts a framework-agnostic handler to a Next.js route handler.
 * The context factory is injected so tests can call handlers directly with a local DB.
 */
export function makeRoute(getCtx: () => AppContext | Promise<AppContext>) {
  return (fn: Handler) =>
    async (req: Request, nextCtx?: { params?: Promise<Params> | Params }): Promise<Response> => {
      try {
        const params = (await nextCtx?.params) ?? {};
        return await fn(req, await getCtx(), params);
      } catch (e) {
        return errorResponse(e);
      }
    };
}
