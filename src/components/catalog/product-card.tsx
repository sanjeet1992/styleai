import Link from "next/link";
import type { ProductCard as Card } from "@/server/catalog";
import { Price } from "./price";
import { img } from "@/lib/images";

export function ProductCard({ p, priority = false }: { p: Card; priority?: boolean }) {
  return (
    <article className="group relative">
      <Link href={`/products/${p.slug}`} className="block">
        <div className="relative aspect-[4/5] overflow-hidden rounded-[var(--radius-img)] bg-mist">
          {p.image_src ? (
            <img
              src={img(p.image_src)}
              alt={p.image_alt ?? p.name}
              loading={priority ? "eager" : "lazy"}
              decoding="async"
              width={400}
              height={500}
              className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="grid size-full place-items-center text-sm text-ink-soft">No image yet</div>
          )}
          {p.is_demo === 1 && <span className="demo-tag absolute left-2 top-2">Demo item</span>}
        </div>
        <div className="mt-3 grid gap-0.5">
          <p className="text-sm text-ink-soft">{p.brand_name}</p>
          <h3 className="font-sans text-[0.98rem] font-medium leading-snug">{p.name}</h3>
          <Price price={p.price_paise} original={p.original_price_paise} demo={p.is_demo === 1} size="sm" />
        </div>
      </Link>
    </article>
  );
}

export function ProductGrid({ items, emptyText = "Nothing matches these filters yet. Try removing one." }: { items: Card[]; emptyText?: string }) {
  if (items.length === 0) {
    return <p className="rounded border border-dashed border-ink/25 p-10 text-center text-ink-soft">{emptyText}</p>;
  }
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
      {items.map((p, i) => (
        <ProductCard key={p.id} p={p} priority={i < 4} />
      ))}
    </div>
  );
}
