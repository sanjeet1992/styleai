export class NotFoundError extends Error { digest = "NEXT_NOT_FOUND"; }
export class RedirectError extends Error { constructor(public url: string) { super(`redirect:${url}`); } }
export function notFound(): never { throw new NotFoundError("not found"); }
export function redirect(url: string): never { throw new RedirectError(url); }
export function usePathname() { return (globalThis as { __path?: string }).__path ?? "/"; }
export function useSearchParams() { return new URLSearchParams(); }
export function useRouter() { return { push() {}, refresh() {}, replace() {}, back() {} }; }
