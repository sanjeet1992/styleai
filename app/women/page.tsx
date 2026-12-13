import type { Metadata } from "next";
import { CatalogView, loadCatalog, parseQuery, type SearchParams } from "@/components/catalog/catalog-view";
import { PageIntro } from "@/components/site/demo-notice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Women’s fashion", description: "Dresses, kurta sets, tops, tailoring and shoes for women from many brands.", alternates: { canonical: "/women" } };

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const data = await loadCatalog(parseQuery(await searchParams, { gender: "women" }));
  return (
    <>
      <PageIntro title="Women">Dresses, kurta sets, tailoring and shoes. Unisex pieces are included too.</PageIntro>
      <div className="page">
        <CatalogView basePath="/women" data={data} hide={["gender"]} />
      </div>
    </>
  );
}
