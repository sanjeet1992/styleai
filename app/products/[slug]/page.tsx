import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProductBySlug, listProducts } from "@/server/catalog";
import { productQuerySchema } from "@/server/validation";
import { currentUser, db } from "@/server/session";
import { parseChart } from "@/lib/size-engine";
import { relativeDate, titleCase } from "@/lib/format";
import { Price } from "@/components/catalog/price";
import { ProductCard } from "@/components/catalog/product-card";
import { WishlistButton } from "@/components/forms/wishlist-button";
import { SizeTool } from "@/components/forms/size-tool";
import { ShareButtons } from "@/components/forms/share-button";
import { DemoNotice } from "@/components/site/demo-notice";
import { CameraIcon, ExternalIcon } from "@/components/icons";
import { img as toUrl } from "@/lib/images";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getProductBySlug(db(), (await params).slug);
  if (!p) return { title: "Product not found" };
  return {
    title: `${p.name} by ${p.brand_name}`,
    description: (p.description ?? `${p.name} by ${p.brand_name}`).slice(0, 155),
    alternates: { canonical: `/products/${p.slug}` },
    openGraph: { images: p.images[0] ? [{ url: p.images[0].src, alt: p.images[0].alt }] : undefined },
    robots: p.is_demo ? { index: false } : undefined,
  };
}

export default async function ProductPage({ params }: Props) {
  const database = db();
  const p = await getProductBySlug(database, (await params).slug);
  if (!p) notFound();
  const [user, related, chartRow] = await Promise.all([
    currentUser(),
    listProducts(database, productQuerySchema.parse({ category: p.category_slug, pageSize: 5 })),
    p.size_chart_id ? database.prepare("SELECT name, chart_json FROM size_charts WHERE id = ?").bind(p.size_chart_id).first<{ name: string; chart_json: string }>() : null,
  ]);
  const inWishlist = user
    ? !!(await database
        .prepare("SELECT 1 FROM wishlist_items wi JOIN wishlists w ON w.id = wi.wishlist_id WHERE w.user_id = ? AND wi.product_id = ?")
        .bind(user.id, p.id)
        .first())
    : false;
  const chart = parseChart(chartRow?.chart_json);
  const colors = [...new Set(p.variants.map((v) => v.color))];
  const sizes = [...new Set(p.variants.map((v) => v.size))];
  const dims = chart ? (["chest", "waist", "hip", "shoulder", "inseam", "foot"] as const).filter((d) => chart.some((r) => r[d])) : [];

  // Structured data only states facts we have; demo items never advertise a price/offer.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    brand: { "@type": "Brand", name: p.brand_name },
    image: p.images.map((i) => i.src),
    description: p.description ?? undefined,
    ...(!p.is_demo && p.price_paise
      ? { offers: { "@type": "Offer", priceCurrency: "INR", price: (p.price_paise / 100).toFixed(2), availability: p.availability === "in_stock" ? "https://schema.org/InStock" : p.availability === "out_of_stock" ? "https://schema.org/OutOfStock" : undefined } }
      : {}),
  };

  return (
    <div className="page pt-6">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-soft">
        <ol className="flex flex-wrap gap-2">
          <li>
            <Link href={`/${p.gender === "unisex" ? "unisex" : p.gender}`} className="hover:underline">
              {titleCase(p.gender)}
            </Link>{" "}
            /
          </li>
          <li>
            <Link href={`/explore?category=${p.category_slug}`} className="hover:underline">
              {p.category_name}
            </Link>{" "}
            /
          </li>
          <li aria-current="page">{p.name}</li>
        </ol>
      </nav>

      <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
        <div className="grid grid-cols-2 gap-2">
          {p.images.map((img, i) => (
            <div key={img.src} className={`overflow-hidden rounded-[var(--radius-img)] bg-mist ${i === 0 ? "col-span-2" : ""}`}>
              <img src={toUrl(img.src)} alt={img.alt} width={800} height={1000} loading={i === 0 ? "eager" : "lazy"} className="aspect-[4/5] size-full object-cover" />
            </div>
          ))}
        </div>

        <div className="grid content-start gap-6 lg:sticky lg:top-24">
          <div>
            <Link href={`/brands/${p.brand_slug}`} className="text-ink-soft hover:underline">
              {p.brand_name}
            </Link>
            <h1 className="mt-1 text-4xl md:text-5xl">{p.name}</h1>
            <div className="mt-4">
              <Price price={p.price_paise} original={p.original_price_paise} demo={p.is_demo === 1} />
            </div>
            <p className="mt-1 text-sm text-ink-soft">
              {p.availability === "unknown" ? "Stock is confirmed on the retailer’s site" : p.availability === "in_stock" ? "In stock at retailer" : "Out of stock at retailer"}. Last updated {relativeDate(p.last_synced_at ?? p.updated_at)}.
            </p>
          </div>

          {p.is_demo === 1 && <DemoNotice>This is a demo item from a fictional brand. The price is a sample and there is no live retailer link.</DemoNotice>}

          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[0.95rem]">
            <dt className="text-ink-soft">Colours</dt>
            <dd>{colors.join(", ")}</dd>
            <dt className="text-ink-soft">Sizes</dt>
            <dd>{sizes.join(", ")}</dd>
            {p.material && (
              <>
                <dt className="text-ink-soft">Material</dt>
                <dd>{p.material}</dd>
              </>
            )}
            <dt className="text-ink-soft">Fit</dt>
            <dd>{titleCase(p.fit_type)}</dd>
            {p.retailer_name && (
              <>
                <dt className="text-ink-soft">Sold by</dt>
                <dd>{p.retailer_name}</dd>
              </>
            )}
          </dl>

          <div className="flex flex-wrap gap-3">
            {p.links.length > 0 ? (
              p.links.map((l) => (
                <a key={l.id} href={`/go/${l.id}`} rel="sponsored nofollow noopener" target="_blank" className="btn btn-primary flex-1">
                  Buy at {l.retailer_name} <ExternalIcon />
                </a>
              ))
            ) : (
              <button type="button" disabled className="btn btn-primary flex-1" aria-describedby="no-link">
                Retailer link not available
              </button>
            )}
            <WishlistButton productId={p.id} initialSaved={inWishlist} loggedIn={!!user} />
          </div>
          {p.links.length === 0 && (
            <p id="no-link" className="-mt-3 text-sm text-ink-soft">
              {p.is_demo ? "Demo items have no shopping link." : "We don’t have an authorised link for this product yet."}
            </p>
          )}
          {p.links.length > 0 && <p className="-mt-3 text-sm text-ink-soft">Opens the retailer’s site. We may earn a commission; your price doesn’t change.</p>}

          <Link href={`/try-on?product=${p.id}`} className="btn btn-ghost">
            <CameraIcon /> Try this on
          </Link>

          <ShareButtons title={`${p.name} by ${p.brand_name}`} path={`/products/${p.slug}`} />

          <SizeTool productId={p.id} slot={p.slot} loggedIn={!!user} />

          {p.description && <p className="text-ink-soft">{p.description}</p>}
        </div>
      </div>

      {chart && (
        <section aria-labelledby="chart" className="mt-16">
          <h2 id="chart" className="text-3xl">
            Size chart
          </h2>
          <p className="mt-1 text-sm text-ink-soft">{chartRow?.name}. Body measurements in centimetres.</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[28rem] border-collapse text-left text-[0.95rem]">
              <thead>
                <tr className="border-b-2 border-ink">
                  <th scope="col" className="py-2 pr-6">
                    Size
                  </th>
                  {dims.map((d) => (
                    <th key={d} scope="col" className="py-2 pr-6 font-semibold">
                      {d === "foot" ? "Foot length" : titleCase(d)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {chart.map((r) => (
                  <tr key={r.size} className="border-b border-ink/10">
                    <th scope="row" className="py-2 pr-6">
                      {r.size}
                    </th>
                    {dims.map((d) => (
                      <td key={d} className="py-2 pr-6 tabular-nums">
                        {r[d] ? `${r[d]![0]}–${r[d]![1]}` : "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section aria-labelledby="related" className="mt-16">
        <h2 id="related" className="mb-6 text-3xl">
          More {p.category_name.toLowerCase()}
        </h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {related.items
            .filter((r) => r.id !== p.id)
            .slice(0, 4)
            .map((r) => (
              <ProductCard key={r.id} p={r} />
            ))}
        </div>
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </div>
  );
}
