"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api-client";
import { formatPaise } from "@/lib/format";
import { OCCASIONS } from "@/lib/site";
import { img } from "@/lib/images";

interface Outfit {
  title: string;
  note: string;
  total_paise: number;
  items: { productId: number; slot: string; name: string; brand: string; price_paise: number }[];
}
interface StylistResponse {
  outfits: Outfit[];
  engine: { narrator: string; aiConnected: boolean };
  demo: boolean;
}

export function StylistForm({ brands, images, loggedIn, slugs }: { brands: { slug: string; name: string }[]; images: Record<number, string | null>; slugs: Record<number, string>; loggedIn: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<StylistResponse | null>(null);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [occasion, setOccasion] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const res = await api<StylistResponse>("/api/stylist", {
      body: {
        occasion: fd.get("occasion"),
        gender: fd.get("gender"),
        budgetRupees: fd.get("budgetRupees"),
        style: fd.get("style") || undefined,
        colors: String(fd.get("colors") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
        brands: fd.getAll("brands"),
      },
    });
    setBusy(false);
    if (res.ok) {
      setData(res.data!);
      setOccasion(String(fd.get("occasion")));
    } else setError(res.error!.fields ? Object.values(res.error!.fields).join(" ") : res.error!.message);
  }

  async function save(o: Outfit) {
    const res = await api("/api/outfits", { body: { name: o.title.slice(0, 80), occasion, source: "stylist", items: o.items.map((i) => ({ productId: i.productId, slot: i.slot })) } });
    setSaved((s) => ({ ...s, [o.title]: res.ok ? "Saved to your outfits" : res.error!.message }));
  }

  return (
    <div className="grid gap-12 lg:grid-cols-[22rem_1fr]">
      <form onSubmit={submit} className="grid content-start gap-5">
        <fieldset>
          <legend className="field-label mb-2">Occasion</legend>
          <div className="flex flex-wrap gap-2">
            {OCCASIONS.map((o, i) => (
              <label key={o.key} className="chip cursor-pointer">
                <input type="radio" name="occasion" value={o.key} defaultChecked={i === 0} className="sr-only" />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="field-label mb-2">Dress me in</legend>
          <div className="flex flex-wrap gap-2">
            {[["women", "Womenswear"], ["men", "Menswear"], ["unisex", "Unisex"]].map(([v, l], i) => (
              <label key={v} className="chip cursor-pointer">
                <input type="radio" name="gender" value={v} defaultChecked={i === 0} className="sr-only" />
                {l}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="field">
          <label htmlFor="st-budget" className="field-label">
            Total budget for the outfit (₹)
          </label>
          <input id="st-budget" name="budgetRupees" type="number" min={500} step={100} defaultValue={8000} className="input" inputMode="numeric" required />
        </div>
        <div className="field">
          <label htmlFor="st-style" className="field-label">
            Style
          </label>
          <select id="st-style" name="style" className="input" defaultValue="">
            <option value="">Surprise me</option>
            <option value="minimal">Minimal</option>
            <option value="classic">Classic</option>
            <option value="street">Street</option>
            <option value="bohemian">Bohemian</option>
            <option value="smart-casual">Smart casual</option>
            <option value="traditional">Traditional</option>
            <option value="athleisure">Athleisure</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="st-colors" className="field-label">
            Colours you like
          </label>
          <input id="st-colors" name="colors" className="input" placeholder="Black, Indigo, Sage" />
        </div>
        <fieldset>
          <legend className="field-label mb-2">Preferred brands (optional)</legend>
          <div className="flex flex-wrap gap-2">
            {brands.map((b) => (
              <label key={b.slug} className="chip cursor-pointer">
                <input type="checkbox" name="brands" value={b.slug} className="sr-only" />
                {b.name}
              </label>
            ))}
          </div>
        </fieldset>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Putting outfits together…" : "Build outfits"}
        </button>
      </form>

      <section aria-live="polite" aria-label="Stylist suggestions" className="grid content-start gap-8">
        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
        {!data && !error && (
          <div className="rounded-md border border-dashed border-ink/25 p-10 text-ink-soft">
            Pick an occasion and a budget. You’ll get up to three complete outfits made from pieces in the catalogue, all within budget.
          </div>
        )}
        {data && (
          <>
            <p className="text-sm text-ink-soft">
              {data.engine.aiConnected
                ? "Outfits are picked by our matching rules from the catalogue; notes are written by AI."
                : "Outfits are picked by our matching rules from the catalogue. No AI model is connected, so notes are template text."}
              {data.demo ? " Catalogue is demo data." : ""}
            </p>
            {data.outfits.length === 0 && <p className="rounded-md bg-chalk p-6">Nothing fits that budget and occasion yet. Try raising the budget or choosing another occasion.</p>}
            {data.outfits.map((o) => (
              <article key={o.title} className="grid gap-4 border-t border-ink/15 pt-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-3xl">{o.title}</h3>
                  <p className="font-semibold">{formatPaise(o.total_paise)}</p>
                </div>
                <p className="max-w-prose text-ink-soft">{o.note}</p>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {o.items.map((i) => (
                    <li key={i.productId}>
                      <Link href={`/products/${slugs[i.productId] ?? ""}`} className="block">
                        <div className="aspect-[4/5] overflow-hidden rounded bg-mist">{images[i.productId] && <img src={img(images[i.productId])} alt="" className="size-full object-cover" loading="lazy" />}</div>
                        <p className="mt-2 text-sm leading-tight">{i.name}</p>
                        <p className="text-xs text-ink-soft">
                          {i.brand}, {formatPaise(i.price_paise)}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
                <div className="flex items-center gap-4">
                  {loggedIn ? (
                    <button type="button" className="btn btn-ghost" onClick={() => save(o)} disabled={!!saved[o.title]}>
                      Save outfit
                    </button>
                  ) : (
                    <Link href="/login?next=/stylist" className="btn btn-ghost">
                      Log in to save
                    </Link>
                  )}
                  {saved[o.title] && (
                    <span role="status" className="text-sm">
                      {saved[o.title]}
                    </span>
                  )}
                </div>
              </article>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
