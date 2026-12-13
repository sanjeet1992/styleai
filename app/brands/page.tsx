import type { Metadata } from "next";
import Link from "next/link";
import { listBrands } from "@/server/catalog";
import { db } from "@/server/session";
import { PageIntro, DemoNotice } from "@/components/site/demo-notice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Brand directory", description: "Every brand on StyleAI, A to Z.", alternates: { canonical: "/brands" } };

export default async function BrandsPage() {
  const brands = await listBrands(db());
  const groups = new Map<string, typeof brands>();
  for (const b of brands) {
    const letter = b.name[0]!.toUpperCase();
    groups.set(letter, [...(groups.get(letter) ?? []), b]);
  }
  return (
    <>
      <PageIntro title="Brands">Every label in the catalogue, A to Z.</PageIntro>
      <div className="page grid gap-10">
        <DemoNotice>
          Brands are listed by name only. Their products and photos appear here once an authorised retailer feed is connected. Items marked “Demo” are fictional and used for testing.
        </DemoNotice>
        {brands.length === 0 && <p className="text-ink-soft">No brands yet. An admin can add them from the dashboard.</p>}
        {[...groups.entries()].map(([letter, list]) => (
          <section key={letter} aria-labelledby={`l-${letter}`} className="grid gap-4 border-t border-ink/15 pt-6 md:grid-cols-[6rem_1fr]">
            <h2 id={`l-${letter}`} className="text-5xl">
              {letter}
            </h2>
            <ul className="grid gap-6 sm:grid-cols-2">
              {list.map((b) => (
                <li key={b.id}>
                  <Link href={`/brands/${b.slug}`} className="group block">
                    <span className="font-display text-3xl group-hover:underline">{b.name}</span>
                    <span className="mt-1 block text-ink-soft">{b.segment ?? b.description}</span>
                    <span className="mt-1 block text-sm">
                      {b.is_demo ? "Demo brand · " : b.origin ? `${b.origin} · ` : ""}
                      {b.product_count > 0 ? `${b.product_count} pieces` : "Products coming soon"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
