import type { Metadata } from "next";
import Link from "next/link";
import { requirePageUser, db } from "@/server/session";
import { loadAccount } from "@/server/handlers/account";
import { listBrands } from "@/server/catalog";
import { appContext } from "@/server/runtime";
import { DangerZone, ProfileForm } from "@/components/forms/account-forms";
import { LogoutButton } from "@/components/forms/simple-forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your account", robots: { index: false } };

export default async function AccountPage() {
  const user = await requirePageUser("/account");
  const [acc, brands, jobs] = await Promise.all([
    loadAccount(appContext(), user.id),
    listBrands(db()),
    db()
      .prepare("SELECT j.id, j.status, j.is_demo, j.created_at, p.name AS product_name FROM tryon_jobs j JOIN products p ON p.id = j.product_id WHERE j.user_id = ? ORDER BY j.created_at DESC LIMIT 6")
      .bind(user.id)
      .all<{ id: string; status: string; is_demo: number; created_at: string; product_name: string }>(),
  ]);
  return (
    <div className="page grid gap-14 pt-10 md:pt-16">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="text-5xl md:text-6xl">Hello, {acc.profile.display_name ?? user.name}.</h1>
          <p className="mt-2 text-ink-soft">{user.email}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/account/measurements" className="btn btn-primary">
            My measurements
          </Link>
          <Link href="/wishlist" className="btn btn-ghost">
            Wishlist
          </Link>
          <Link href="/outfit-builder" className="btn btn-ghost">
            Saved outfits
          </Link>
          <LogoutButton />
        </div>
      </div>

      <section aria-labelledby="profile" className="grid gap-6 md:grid-cols-[14rem_1fr]">
        <h2 id="profile" className="text-3xl">
          Profile and preferences
        </h2>
        <ProfileForm profile={acc.profile} prefs={acc.preferences} brands={brands.map((b) => ({ slug: b.slug, name: b.name }))} />
      </section>

      <section aria-labelledby="tryons" className="grid gap-6 md:grid-cols-[14rem_1fr]">
        <h2 id="tryons" className="text-3xl">
          Recent try-ons
        </h2>
        {jobs.results.length === 0 ? (
          <p className="text-ink-soft">
            No try-ons yet.{" "}
            <Link href="/try-on" className="underline">
              Try something on
            </Link>
            .
          </p>
        ) : (
          <ul className="grid gap-2">
            {jobs.results.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 py-3">
                <span>{j.product_name}</span>
                <span className="text-sm text-ink-soft">
                  {j.status === "succeeded" ? (
                    <a className="underline" href={`/api/tryon/${j.id}/result`} target="_blank" rel="noopener">
                      View result
                    </a>
                  ) : (
                    j.status
                  )}
                  {j.is_demo ? " (demo)" : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="privacy" className="grid gap-6 md:grid-cols-[14rem_1fr]">
        <h2 id="privacy" className="text-3xl">
          Privacy and data
        </h2>
        <DangerZone storedPhotos={acc.storedPhotos} />
      </section>
    </div>
  );
}
