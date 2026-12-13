import { NextResponse, type NextRequest } from "next/server";

/**
 * Edge gate for signed-in areas: if there is no session cookie at all, answer with a real
 * 307 to /login (pages still validate the session and role themselves — this is not the auth check).
 */
const PROTECTED = ["/account", "/wishlist", "/admin"];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`)) && !request.cookies.get("styleai_session")?.value) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url, 307);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/account/:path*", "/wishlist", "/admin/:path*"] };
