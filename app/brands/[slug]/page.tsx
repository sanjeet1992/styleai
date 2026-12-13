import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBrand } from "@/server/catalog";
import { db } from "@/server/session";
import { CatalogView, loadCatalog, parseQuery, type SearchParams } from "@/components/catalog/catalog-view";
import { PageIntro } from "@/components/site/demo-notice";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }>; searchParams: SearchParams };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const b = await getBrand(db(), (await params).slug);
  return b ? { title: b.name, description: b.description ?? `Shop ${b.name} on StyleAI.`, alternates: { canonical: `/brands/${b.slug}` } } : { title: "Brand not found" };
}

export default async function BrandPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const brand = await getBrand(db(), slug);
  if (!brand) notFound();
  const data = await loadCatalog(parseQuery(await searchParams, { brand: slug }));
  return (
    <>
      <PageIntro title={brand.name} aside={brand.is_demo ? <span className="demo-tag">Demo brand</span> : undefined}>
        {brand.description}
      </PageIntro>
      <div className="page">
        <CatalogView basePath={`/brands/${slug}`} data={data} hide={["brand"]} />
      </div>
    </>
  );
}
