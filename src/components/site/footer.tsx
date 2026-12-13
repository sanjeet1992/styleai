import Link from "next/link";
import { NewsletterForm } from "../forms/newsletter-form";

const COLS = [
  { title: "Shop", links: [["/men", "Men"], ["/women", "Women"], ["/unisex", "Unisex"], ["/brands", "All brands"], ["/explore", "Explore"], ["/edits/wedding-outfits-under-5000", "Wedding edit"]] },
  { title: "Tools", links: [["/try-on", "Virtual try-on"], ["/try-on/live", "Camera try-on"], ["/stylist", "Personal stylist"], ["/outfit-builder", "Outfit builder"], ["/size-guide", "Find my size"]] },
  { title: "StyleAI", links: [["/about", "About"], ["/contact", "Contact"], ["/affiliate-disclosure", "Affiliate disclosure"], ["/privacy", "Privacy policy"], ["/terms", "Terms"]] },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-ink text-chalk">
      <div className="tape" aria-hidden="true" />
      <div className="page grid gap-12 py-14 md:grid-cols-[1.3fr_2fr]">
        <div className="max-w-sm">
          <p className="font-display text-3xl leading-tight">New arrivals and fit notes, once a fortnight.</p>
          <NewsletterForm />
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {COLS.map((c) => (
            <div key={c.title}>
              <h2 className="mb-3 font-sans text-sm font-semibold text-haldi">{c.title}</h2>
              <ul className="grid gap-2 text-[0.95rem] text-chalk/85">
                {c.links.map(([href, label]) => (
                  <li key={href}>
                    <Link href={href} className="hover:text-chalk hover:underline">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="page py-6 text-sm text-chalk/70">
          StyleAI earns a commission when you buy through some retailer links, at no extra cost to you. Prices and stock are set by retailers and can change.{" "}
          <Link href="/affiliate-disclosure" className="underline">
            How this works
          </Link>
          . © {new Date().getFullYear()} StyleAI.
        </p>
      </div>
    </footer>
  );
}
