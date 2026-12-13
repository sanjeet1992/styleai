import type { Metadata } from "next";
import { listBrands } from "@/server/catalog";
import { currentUser, db } from "@/server/session";
import { pickerProducts } from "@/server/page-data";
import { PageIntro } from "@/components/site/demo-notice";
import { StylistForm } from "@/components/stylist/stylist-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "AI personal stylist", description: "Complete outfits for your occasion and budget, built from the StyleAI catalogue.", alternates: { canonical: "/stylist" } };

export default async function StylistPage() {
  const database = db();
  const [user, brands, products] = await Promise.all([currentUser(), listBrands(database), pickerProducts(database, { limit: 500 })]);
  return (
    <>
      <PageIntro title="Personal stylist">Tell us where you’re going and what you’d like to spend. We’ll put together complete outfits from the catalogue.</PageIntro>
      <div className="page">
        <StylistForm
          brands={brands.map((b) => ({ slug: b.slug, name: b.name }))}
          images={Object.fromEntries(products.map((p) => [p.id, p.image_src]))}
          slugs={Object.fromEntries(products.map((p) => [p.id, p.slug]))}
          loggedIn={!!user}
        />
      </div>
    </>
  );
}
