import type { Metadata } from "next";
import { CatalogView, loadCatalog, parseQuery, type SearchParams } from "@/components/catalog/catalog-view";
import { PageIntro } from "@/components/site/demo-notice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "All products", description: "The full StyleAI product listing.", alternates: { canonical: "/products" } };

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const data = await loadCatalog(parseQuery(await searchParams));
  return (
    <>
      <PageIntro title="All products">The full listing, sorted the way you like.</PageIntro>
      <div className="page">
        <CatalogView basePath="/products" data={data} />
      </div>
    </>
  );
}
