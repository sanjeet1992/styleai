import type { Metadata } from "next";
import { CatalogView, loadCatalog, parseQuery, type SearchParams } from "@/components/catalog/catalog-view";
import { PageIntro } from "@/components/site/demo-notice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Unisex fashion", description: "Tees, hoodies, outerwear and sneakers designed for everyone.", alternates: { canonical: "/unisex" } };

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const data = await loadCatalog(parseQuery(await searchParams, { gender: "unisex" }));
  return (
    <>
      <PageIntro title="Unisex">Pieces cut for everyone: tees, hoodies, outerwear and sneakers.</PageIntro>
      <div className="page">
        <CatalogView basePath="/unisex" data={data} hide={["gender"]} />
      </div>
    </>
  );
}
