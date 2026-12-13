import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageUser } from "@/server/session";
import { RESOURCES } from "@/server/admin-resources";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser("/admin");
  // Non-staff get a 404, not a hint that an admin area exists.
  if (user.role === "user") notFound();
  const visible = RESOURCES.filter((r) => r.minRole === "editor" || user.role === "admin");
  return (
    <div className="page grid grid-cols-[minmax(0,1fr)] gap-8 pt-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <nav aria-label="Admin" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
        <p className="mb-3 font-display text-2xl">Admin</p>
        <ul className="flex gap-1 overflow-x-auto pb-2 text-[0.95rem] lg:grid lg:overflow-visible">
          <li>
            <Link href="/admin" className="block whitespace-nowrap rounded px-3 py-2 hover:bg-mist">
              Overview
            </Link>
          </li>
          {visible.map((r) => (
            <li key={r.key}>
              <Link href={`/admin/${r.key}`} className="block whitespace-nowrap rounded px-3 py-2 hover:bg-mist">
                {r.label}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-ink-soft">Signed in as {user.email} ({user.role})</p>
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
