import Link from "next/link";
import { NAV } from "@/lib/site";
import { HeartIcon, SearchIcon, UserIcon } from "../icons";
import { MobileMenu } from "./mobile-menu";

export function SiteHeader({ user }: { user: { name: string; isStaff: boolean } | null }) {
  return (
    <header className="sticky top-0 z-40 border-b border-mist bg-paper/95 backdrop-blur">
      <div className="page flex h-16 items-center gap-6">
        <MobileMenu user={user} />
        <Link href="/" className="font-display text-2xl tracking-tight" aria-label="StyleAI home">
          Style<span className="italic">AI</span>
        </Link>
        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-6 text-[0.95rem]">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="py-2 hover:underline hover:decoration-haldi hover:decoration-2 hover:underline-offset-8">
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <Link href="/explore" className="grid size-11 place-items-center rounded-full hover:bg-mist" aria-label="Search the catalogue">
            <SearchIcon />
          </Link>
          <Link href="/wishlist" className="grid size-11 place-items-center rounded-full hover:bg-mist" aria-label="Wishlist">
            <HeartIcon />
          </Link>
          {user ? (
            <Link href="/account" className="ml-1 hidden items-center gap-2 rounded-full px-3 py-2 hover:bg-mist sm:flex">
              <UserIcon />
              <span className="max-w-[10ch] truncate text-sm">{user.name}</span>
            </Link>
          ) : (
            <Link href="/login" className="btn btn-ghost ml-2 hidden min-h-10 sm:inline-flex">
              Log in
            </Link>
          )}
          {user?.isStaff && (
            <Link href="/admin" className="ml-1 hidden text-sm underline underline-offset-4 xl:inline">
              Admin
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
