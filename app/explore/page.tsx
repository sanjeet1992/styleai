import type { Metadata } from "next";
import { CatalogView, loadCatalog, parseQuery, type SearchParams } from "@/components/catalog/catalog-view";
import { PageIntro } from "@/components/site/demo-notice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Explore fashion", description: "Search and filter clothing across brands by category, size, colour, price and style.", alternates: { canonical: "/explore" } };

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const data = await loadCatalog(parseQuery(await searchParams));
  return (
    <>
      <PageIntro title="Explore">Everything in the catalogue, across every brand. Filter by size, colour, price or style.</PageIntro>
      <div className="page">
        <CatalogView basePath="/explore" data={data} />
      </div>
    </>
  );
}
