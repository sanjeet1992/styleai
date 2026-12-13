import Link from "next/link";
import { getProductCardsByIds, listBrands, listProducts } from "@/server/catalog";
import { productQuerySchema } from "@/server/validation";
import { runStylist } from "@/server/handlers/ai";
import { appContext } from "@/server/runtime";
import { db } from "@/server/session";
import { ProductCard } from "@/components/catalog/product-card";
import { DemoNotice } from "@/components/site/demo-notice";
import { CameraIcon, SearchIcon, SparkIcon, TapeIcon } from "@/components/icons";
import { BUDGETS, OCCASIONS } from "@/lib/site";
import { EDITS } from "@/lib/edits";
import { formatPaise } from "@/lib/format";
import { img } from "@/lib/images";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const database = db();
  const q = (o: object) => productQuerySchema.parse(o);
  const [trending, newest, brands, hero, outfitsW, outfitsM] = await Promise.all([
    listProducts(database, q({ sort: "popular", pageSize: 8 })),
    listProducts(database, q({ sort: "newest", pageSize: 4 })),
    listBrands(database),
    listProducts(database, q({ category: "shirts", sort: "popular", pageSize: 1 })),
    runStylist(appContext(), { occasion: "date", gender: "women", budgetRupees: 9000, colors: [], brands: [] }),
    runStylist(appContext(), { occasion: "office", gender: "men", budgetRupees: 12000, colors: [], brands: [] }),
  ]);
  const heroItem = hero.items[0] ?? trending.items[0];
  const anyDemo = trending.items.some((p) => p.is_demo === 1);
  const outfits = [outfitsW.outfits[0], outfitsM.outfits[0]].filter((o) => o !== undefined);
  const outfitCards = await getProductCardsByIds(database, outfits.flatMap((o) => o.items.map((i) => i.productId)));

  return (
    <>
      {/* Hero: the fitting room — search + a live sizing tag, sitting on the tape measure */}
      <section className="relative overflow-hidden">
        <div className="page grid items-end gap-10 pb-12 pt-10 md:grid-cols-[1.25fr_1fr] md:pt-20">
          <div>
            <h1 className="text-[3.1rem] leading-[0.98] sm:text-7xl lg:text-[5.6rem]">Every brand’s fitting room, in one place.</h1>
            <p className="mt-6 max-w-lg text-lg text-ink-soft">
              Browse clothing from many labels, try pieces on with your photo, and get a size from your own measurements. When you’re ready, buy from the retailer.
            </p>
            <form action="/explore" method="get" role="search" className="mt-8 flex max-w-xl items-center gap-2 rounded-full border border-ink/20 bg-chalk p-1.5 pl-5 focus-within:border-ink">
              <SearchIcon className="shrink-0 text-ink-soft" />
              <label htmlFor="hero-q" className="sr-only">
                Search clothing
              </label>
              <input id="hero-q" name="q" placeholder="Try “linen shirt” or “kurta set”" className="min-w-0 flex-1 bg-transparent py-2 outline-none" />
              <button className="btn btn-primary" type="submit">
                Search
              </button>
            </form>
          </div>
          {heroItem && (
            <Link href={`/products/${heroItem.slug}`} className="relative mx-auto w-full max-w-sm md:mr-0">
              <div className="aspect-[4/5] overflow-hidden rounded-[var(--radius-img)] bg-mist">
                {heroItem.image_src && <img src={img(heroItem.image_src)} alt={heroItem.image_alt ?? heroItem.name} width={400} height={500} className="size-full object-cover" />}
              </div>
              <div className="absolute -bottom-6 left-3 w-60 rotate-[-3deg] rounded-sm bg-chalk p-4 shadow-[0_12px_30px_-12px_rgba(28,36,82,0.45)] sm:-left-10">
                <p className="text-xs text-ink-soft">Size suggestion for {heroItem.name}</p>
                <p className="mt-1 font-display text-4xl">M</p>
                <p className="mt-1 text-sm">Chest 97 cm sits in the middle of this brand’s M range.</p>
                <p className="mt-2 text-xs text-ink-soft">Example using sample measurements</p>
              </div>
            </Link>
          )}
        </div>
        <div className="tape mt-6" aria-hidden="true" />
      </section>

      {/* Gender categories — typographic, no stock imagery */}
      <section aria-label="Shop by category" className="page mt-14">
        <div className="grid gap-px overflow-hidden rounded-md border border-ink/15 bg-ink/15 sm:grid-cols-3">
        {(
          [
          ["/women", "Women", "Dresses, kurta sets, tailoring"],
          ["/men", "Men", "Shirts, denim, bandhgalas"],
          ["/unisex", "Unisex", "Tees, hoodies, sneakers"],
        ] as const
        ).map(([href, label, sub]) => (
          <Link key={href} href={href} className="group bg-paper p-8 transition-colors hover:bg-ink hover:text-chalk">
            <span className="block font-display text-5xl italic">{label}</span>
            <span className="mt-2 block text-ink-soft group-hover:text-chalk/75">{sub}</span>
          </Link>
        ))}
      </div>
      </section>

      {/* Trending */}
      <section aria-labelledby="trending" className="page mt-24">
        <SectionHead id="trending" title="Trending this week" href="/explore?sort=popular" link="See all trending" />
        {anyDemo && (
          <div className="mb-6">
            <DemoNotice />
          </div>
        )}
        <div className="flex snap-x gap-4 overflow-x-auto pb-2 md:grid md:grid-cols-4 md:overflow-visible">
          {trending.items.slice(0, 8).map((p) => (
            <div key={p.id} className="w-[46vw] shrink-0 snap-start sm:w-[34vw] md:w-auto">
              <ProductCard p={p} />
            </div>
          ))}
        </div>
      </section>

      {/* Occasion + budget discovery */}
      <section aria-labelledby="occasion" className="page mt-24 grid gap-12 md:grid-cols-2">
        <div>
          <h2 id="occasion" className="text-4xl">
            Dressing for something?
          </h2>
          <ul className="mt-6 flex flex-wrap gap-2">
            {OCCASIONS.map((o) => (
              <li key={o.key}>
                <Link href={`/explore?occasion=${o.key}`} className="chip hover:border-ink">
                  {o.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-4xl">Shop by budget</h2>
          <ul className="mt-6 grid gap-px overflow-hidden rounded-md bg-ink/15">
            {BUDGETS.map((b) => (
              <li key={b.label}>
                <Link
                  href={"max" in b ? `/explore?maxPrice=${b.max}&sort=price_desc` : `/explore?minPrice=${b.min}&sort=price_asc`}
                  className="flex items-center justify-between bg-paper px-5 py-4 hover:bg-chalk"
                >
                  <span className="font-medium">{b.label}</span>
                  <TapeIcon className="text-ink-soft" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* SEO edits */}
      <section aria-labelledby="edits" className="page mt-16">
        <h2 id="edits" className="text-3xl">
          Popular edits
        </h2>
        <ul className="mt-5 flex flex-wrap gap-2">
          {EDITS.map((e) => (
            <li key={e.slug}>
              <Link href={`/edits/${e.slug}`} className="chip hover:border-ink">
                {e.title}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Try-on promo */}
      <section aria-labelledby="tryon" className="mt-24 bg-ink text-chalk">
        <div className="page grid gap-10 py-16 md:grid-cols-2 md:py-24">
          <div>
            <h2 id="tryon" className="text-5xl md:text-6xl">
              See it on you before you buy.
            </h2>
            <p className="mt-5 max-w-md text-chalk/80">
              Stand in front of your camera and the piece appears on you in real time, fitted to your shoulders and hips. Or upload one photo for a try-on image — private, and deleted automatically after 24 hours.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/try-on" className="btn btn-accent">
                Try on with a photo
              </Link>
              <Link href="/try-on/live" className="btn border border-white/40 text-chalk hover:bg-white/10">
                <CameraIcon /> Live AR try-on
              </Link>
            </div>
          </div>
          <ol className="grid content-center gap-6">
            {[
              ["Upload a photo", "A clear, well-lit, front-facing photo works best."],
              ["Choose a piece", "Pick anything from the catalogue."],
              ["Review your result", "Download it or delete it. Nothing is shared."],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-5 border-t border-white/15 pt-5">
                <span className="font-display text-4xl text-haldi">{i + 1}</span>
                <div>
                  <p className="font-semibold">{t}</p>
                  <p className="text-chalk/70">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Stylist outfits — built from the actual catalogue */}
      <section aria-labelledby="outfits" className="page mt-24">
        <SectionHead id="outfits" title="Outfits put together this week" href="/stylist" link="Ask the stylist" />
        <div className="grid gap-10 md:grid-cols-2">
          {outfits.map((o) => (
            <article key={o.title} className="grid gap-4">
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="text-2xl">{o.title}</h3>
                <p className="text-sm text-ink-soft">{formatPaise(o.total_paise)} total</p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {o.items.slice(0, 3).map((it) => {
                  const p = outfitCards.find((x) => x.id === it.productId);
                  return (
                    <div key={it.productId} className="aspect-[4/5] overflow-hidden rounded-[var(--radius-img)] bg-mist">
                      {p?.image_src && <img src={img(p.image_src)} alt={it.name} loading="lazy" className="size-full object-cover" />}
                    </div>
                  );
                })}
              </div>
              <p className="text-ink-soft">{o.items.map((i) => i.name).join(", ")}</p>
            </article>
          ))}
        </div>
        <div className="mt-10 flex flex-wrap items-center gap-4 rounded-md bg-chalk p-6">
          <SparkIcon className="text-haldi-deep" />
          <p className="flex-1">Tell the stylist the occasion, your budget and colours you like. It builds complete outfits from what’s in the catalogue.</p>
          <Link href="/stylist" className="btn btn-primary">
            Build my outfit
          </Link>
        </div>
      </section>

      {/* New arrivals */}
      <section aria-labelledby="new" className="page mt-24">
        <SectionHead id="new" title="New arrivals" href="/explore?sort=newest" link="See everything new" />
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
          {newest.items.map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </div>
      </section>

      {/* Featured collections */}
      <section aria-label="Featured collections" className="page mt-24 grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <Link href="/explore?occasion=wedding" className="group flex min-h-80 flex-col justify-end rounded-md bg-[#2b356b] p-8 text-chalk">
          <h2 className="text-5xl">The wedding season edit</h2>
          <p className="mt-3 max-w-sm text-chalk/80">Anarkalis, bandhgalas, juttis and stoles for sangeet to reception.</p>
          <span className="mt-6 underline decoration-haldi decoration-2 underline-offset-8">Browse the edit</span>
        </Link>
        <Link href="/explore?q=linen" className="group flex min-h-80 flex-col justify-end rounded-md bg-haldi p-8">
          <h2 className="text-5xl">Linen for the heat</h2>
          <p className="mt-3 max-w-sm text-ink/80">Breathable shirts, trousers and kurtas.</p>
          <span className="mt-6 underline decoration-2 underline-offset-8">Browse linen</span>
        </Link>
      </section>

      {/* Brands — typographic index */}
      <section aria-labelledby="brands" className="page mt-24">
        <SectionHead id="brands" title="Popular brands" href="/brands" link="All brands" />
        <ul className="grid border-t border-ink/15 sm:grid-cols-2 lg:grid-cols-3">
          {[...brands].sort((a, b) => b.is_featured - a.is_featured || a.is_demo - b.is_demo || b.product_count - a.product_count).slice(0, 9).map((b) => (
            <li key={b.id} className="border-b border-ink/15">
              <Link href={`/brands/${b.slug}`} className="flex items-baseline justify-between gap-4 py-5 pr-4 hover:text-ink-soft">
                <span className="font-display text-3xl">{b.name}</span>
                <span className="text-right text-sm text-ink-soft">{b.product_count > 0 ? `${b.product_count} pieces` : b.segment}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Size + affiliate explainer */}
      <section className="page mt-24 grid gap-10 md:grid-cols-2">
        <div className="rounded-md border border-ink/15 p-8">
          <TapeIcon className="size-8" />
          <h2 className="mt-4 text-3xl">Find your size across brands</h2>
          <p className="mt-3 text-ink-soft">Save your measurements once. Every product page compares them with that brand’s own size chart and tells you how confident the suggestion is.</p>
          <Link href="/size-guide" className="btn btn-ghost mt-6">
            Add my measurements
          </Link>
        </div>
        <div className="rounded-md border border-ink/15 p-8">
          <h2 className="text-3xl">You buy from the retailer</h2>
          <p className="mt-3 text-ink-soft">
            StyleAI doesn’t take payments or hold stock. “Buy at retailer” takes you to the brand or store’s own site, where price, delivery and returns are theirs. We may earn a commission.
          </p>
          <Link href="/affiliate-disclosure" className="btn btn-ghost mt-6">
            Read the disclosure
          </Link>
        </div>
      </section>
    </>
  );
}

function SectionHead({ id, title, href, link }: { id: string; title: string; href: string; link: string }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <h2 id={id} className="text-4xl md:text-5xl">
        {title}
      </h2>
      <Link href={href} className="underline decoration-haldi decoration-2 underline-offset-8 hover:decoration-ink">
        {link}
      </Link>
    </div>
  );
}
