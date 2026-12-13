import { discountPercent, formatPaise } from "@/lib/format";

export function Price({ price, original, demo, size = "md" }: { price: number | null; original: number | null; demo: boolean; size?: "sm" | "md" }) {
  const now = formatPaise(price);
  if (!now) return <p className="text-sm text-ink-soft">Price shown at retailer</p>;
  const off = discountPercent(price, original);
  return (
    <p className={`flex flex-wrap items-baseline gap-x-2 ${size === "md" ? "text-xl" : "text-[0.95rem]"}`}>
      <span className="font-semibold">{now}</span>
      {off && (
        <>
          <s className="text-ink-soft">{formatPaise(original)}</s>
          <span className="text-leaf text-sm font-semibold">{off}% off</span>
        </>
      )}
      {demo && <span className="text-xs text-ink-soft">(sample price)</span>}
    </p>
  );
}
