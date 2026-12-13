import type { Metadata } from "next";
import Link from "next/link";
import { currentUser, db } from "@/server/session";
import { pickerProducts, providerStatus } from "@/server/page-data";
import { PageIntro } from "@/components/site/demo-notice";
import { TryOnStudio } from "@/components/tryon/tryon-studio";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Virtual try-on", description: "Upload a photo and see how a piece could look on you. Private by default.", alternates: { canonical: "/try-on" } };

export default async function TryOnPage({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const [user, products, sp] = await Promise.all([currentUser(), pickerProducts(db(), { tryOnOnly: true, limit: 40 }), searchParams]);
  const status = providerStatus();
  const requested = Number(sp.product);
  const list = products.slice();
  if (requested && !list.some((p) => p.id === requested)) {
    const extra = (await pickerProducts(db(), { limit: 500 })).find((p) => p.id === requested);
    if (extra) list.unshift(extra);
  }
  return (
    <>
      <PageIntro
        title="Virtual try-on"
        aside={
          <Link href="/try-on/live" className="btn btn-ghost">
            Use your camera instead
          </Link>
        }
      >
        Upload one photo, choose a piece, and see a preview. Your photo is private to your account.
      </PageIntro>
      <div className="page">
        <TryOnStudio products={list} initialProductId={requested || null} loggedIn={!!user} providerIsDemo={status.isDemo} retentionHours={status.retentionHours} />
      </div>
    </>
  );
}
