"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NAV } from "@/lib/site";
import { CloseIcon, MenuIcon } from "../icons";

export function MobileMenu({ user }: { user: { name: string; isStaff: boolean } | null }) {
  const pathname = usePathname();
  // The menu is "open for a path": navigating elsewhere closes it without an effect.
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;
  const setOpen = (v: boolean) => setOpenPath(v ? pathname : null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <button type="button" className="grid size-11 place-items-center rounded-full hover:bg-mist lg:hidden" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
        <MenuIcon />
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-50 flex flex-col bg-ink text-chalk lg:hidden">
          <div className="flex h-16 items-center justify-between px-5">
            <span className="font-display text-2xl">
              Style<span className="italic">AI</span>
            </span>
            <button ref={closeRef} type="button" className="grid size-11 place-items-center rounded-full hover:bg-white/10" aria-label="Close menu" onClick={() => setOpen(false)}>
              <CloseIcon />
            </button>
          </div>
          <div className="tape" aria-hidden="true" />
          <nav aria-label="Mobile" className="flex-1 overflow-y-auto px-5 py-6">
            <ul className="grid gap-1">
              {[...NAV, { href: "/explore", label: "Explore everything" }, { href: "/outfit-builder", label: "Outfit builder" }, { href: "/size-guide", label: "Find my size" }, { href: "/wishlist", label: "Wishlist" }].map((n) => (
                <li key={n.href}>
                  <Link href={n.href} className="block py-2 font-display text-3xl">
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="border-t border-white/15 px-5 py-5">
            {user ? (
              <div className="flex items-center justify-between gap-3">
                <Link href="/account" className="underline underline-offset-4">
                  {user.name}’s account
                </Link>
                {user.isStaff && (
                  <Link href="/admin" className="underline underline-offset-4">
                    Admin
                  </Link>
                )}
              </div>
            ) : (
              <div className="flex gap-3">
                <Link href="/login" className="btn btn-accent flex-1">
                  Log in
                </Link>
                <Link href="/register" className="btn flex-1 border border-white/40 text-chalk">
                  Create account
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
