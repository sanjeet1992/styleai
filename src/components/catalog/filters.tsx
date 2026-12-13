import Link from "next/link";
import type { CategoryRow, BrandRow } from "@/server/catalog";
import type { ProductQuery } from "@/server/validation";
import { titleCase } from "@/lib/format";

/**
 * Filters are a plain GET form — works without JavaScript, URLs are shareable & SEO-friendly.
 */
export function Filters({
  action,
  q,
  categories,
  brands,
  sizes,
  colors,
  hide = [],
}: {
  action: string;
  q: Partial<ProductQuery>;
  categories: CategoryRow[];
  brands: BrandRow[];
  sizes: string[];
  colors: string[];
  hide?: ("gender" | "brand")[];
}) {
  return (
    <form action={action} method="get" className="grid gap-6" aria-label="Filter products">
      <div className="field">
        <label htmlFor="f-q" className="field-label">
          Search
        </label>
        <input id="f-q" name="q" defaultValue={q.q ?? ""} className="input" placeholder="Linen shirt, kurta, sneakers…" />
      </div>
      {!hide.includes("gender") && (
        <Select id="f-gender" name="gender" label="For" value={q.gender} options={[["", "Everyone"], ["men", "Men"], ["women", "Women"], ["unisex", "Unisex only"]]} />
      )}
      <Select id="f-cat" name="category" label="Category" value={q.category} options={[["", "All categories"], ...categories.map((c) => [c.slug, c.name] as [string, string])]} />
      {!hide.includes("brand") && (
        <Select id="f-brand" name="brand" label="Brand" value={q.brand} options={[["", "All brands"], ...brands.map((b) => [b.slug, b.name] as [string, string])]} />
      )}
      <Select id="f-size" name="size" label="Size" value={q.size} options={[["", "Any size"], ...sizes.map((s) => [s, s] as [string, string])]} />
      <Select id="f-color" name="color" label="Colour" value={q.color} options={[["", "Any colour"], ...colors.map((c) => [c, c] as [string, string])]} />
      <Select
        id="f-style"
        name="style"
        label="Style"
        value={q.style}
        options={[["", "Any style"], ...["minimal", "classic", "street", "bohemian", "smart-casual", "traditional", "athleisure"].map((s) => [s, titleCase(s)] as [string, string])]}
      />
      <fieldset className="grid gap-2">
        <legend className="field-label mb-1">Price (₹)</legend>
        <div className="grid grid-cols-2 gap-2">
          <input name="minPrice" type="number" min={0} inputMode="numeric" defaultValue={q.minPrice ?? ""} className="input" placeholder="Min" aria-label="Minimum price in rupees" />
          <input name="maxPrice" type="number" min={0} inputMode="numeric" defaultValue={q.maxPrice ?? ""} className="input" placeholder="Max" aria-label="Maximum price in rupees" />
        </div>
      </fieldset>
      <Select id="f-sort" name="sort" label="Sort by" value={q.sort} options={[["popular", "Most popular"], ["newest", "Newest"], ["price_asc", "Price: low to high"], ["price_desc", "Price: high to low"]]} />
      <div className="flex gap-3">
        <button type="submit" className="btn btn-primary flex-1">
          Show results
        </button>
        <Link href={action} className="btn btn-ghost">
          Clear
        </Link>
      </div>
    </form>
  );
}

function Select({ id, name, label, value, options }: { id: string; name: string; label: string; value?: string | number; options: [string, string][] }) {
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <select id={id} name={name} defaultValue={value === undefined ? "" : String(value)} className="input">
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
}
