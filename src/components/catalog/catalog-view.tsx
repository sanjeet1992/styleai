import Link from "next/link";
import { facetValues, listBrands, listCategories, listProducts } from "@/server/catalog";
import { productQuerySchema, type ProductQuery } from "@/server/validation";
import { db } from "@/server/session";
import { Filters } from "./filters";
import { ProductGrid } from "./product-card";
import { DemoNotice } from "../site/demo-notice";

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export function parseQuery(sp: Record<string, string | string[] | undefined>, fixed: Partial<ProductQuery> = {}): ProductQuery {
  const flat = Object.fromEntries(Object.entries(sp).flatMap(([k, v]) => (typeof v === "string" && v !== "" ? [[k, v]] : [])));
  const parsed = productQuerySchema.safeParse({ ...flat, ...fixed });
  return parsed.success ? parsed.data : productQuerySchema.parse(fixed);
}

export async function loadCatalog(query: ProductQuery) {
  const database = db();
  const [result, categories, brands, facets] = await Promise.all([listProducts(database, query), listCategories(database), listBrands(database), facetValues(database)]);
  return { query, result, categories, brands, facets };
}
export type CatalogData = Awaited<ReturnType<typeof loadCatalog>>;

/** Shared listing used by Explore, Men, Women, Unisex, Brand pages and /products. Data is loaded by the page. */
export function CatalogView({ basePath, data, hide, emptyText }: { basePath: string; data: CatalogData; hide?: ("gender" | "brand")[]; emptyText?: string }) {
  const { query, result, categories, brands, facets } = data;
  const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const hasDemo = result.items.some((p) => p.is_demo === 1);

  const pageHref = (page: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== "" && !["page", "pageSize"].includes(k) && !(hide?.includes(k as "gender"))) params.set(k, String(v));
    if (page > 1) params.set("page", String(page));
    const s = params.toString();
    return s ? `${basePath}?${s}` : basePath;
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside>
        <details className="group lg:hidden">
          <summary className="btn btn-ghost w-full cursor-pointer list-none">Filter and sort</summary>
          <div className="mt-6">
            <Filters action={basePath} q={query} categories={categories} brands={brands} sizes={facets.sizes} colors={facets.colors} hide={hide} />
          </div>
        </details>
        <div className="hidden lg:block lg:sticky lg:top-24">
          <Filters action={basePath} q={query} categories={categories} brands={brands} sizes={facets.sizes} colors={facets.colors} hide={hide} />
        </div>
      </aside>
      <section aria-labelledby="results-heading" className="grid content-start gap-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="results-heading" className="font-sans text-base font-medium">
            {result.total} {result.total === 1 ? "piece" : "pieces"}
          </h2>
          {pages > 1 && (
            <p className="text-sm text-ink-soft">
              Page {result.page} of {pages}
            </p>
          )}
        </div>
        {hasDemo && <DemoNotice />}
        <ProductGrid items={result.items} emptyText={emptyText} />
        {pages > 1 && (
          <nav aria-label="Pagination" className="flex items-center justify-center gap-3 pt-4">
            {result.page > 1 ? (
              <Link className="btn btn-ghost" href={pageHref(result.page - 1)} rel="prev">
                Previous
              </Link>
            ) : (
              <span className="btn btn-ghost opacity-40" aria-disabled="true">
                Previous
              </span>
            )}
            {result.page < pages ? (
              <Link className="btn btn-primary" href={pageHref(result.page + 1)} rel="next">
                Next page
              </Link>
            ) : (
              <span className="btn btn-primary opacity-40" aria-disabled="true">
                Next page
              </span>
            )}
          </nav>
        )}
      </section>
    </div>
  );
}
