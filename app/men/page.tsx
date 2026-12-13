import type { Metadata } from "next";
import { CatalogView, loadCatalog, parseQuery, type SearchParams } from "@/components/catalog/catalog-view";
import { PageIntro } from "@/components/site/demo-notice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Men’s fashion", description: "Shirts, denim, ethnic wear, jackets and shoes for men from many brands.", alternates: { canonical: "/men" } };

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const data = await loadCatalog(parseQuery(await searchParams, { gender: "men" }));
  return (
    <>
      <PageIntro title="Men">Shirts, denim, ethnic wear and shoes. Unisex pieces are included too.</PageIntro>
      <div className="page">
        <CatalogView basePath="/men" data={data} hide={["gender"]} />
      </div>
    </>
  );
}
