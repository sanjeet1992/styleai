"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { api } from "@/lib/api-client";
import { formatPaise } from "@/lib/format";
import { TrashIcon } from "../icons";
import { img } from "@/lib/images";

export interface BuilderItem {
  id: number;
  slug: string;
  name: string;
  brand_name: string;
  slot: string;
  gender: string;
  price_paise: number | null;
  image_src: string | null;
}

const SLOTS: [string, string][] = [
  ["top", "Top"],
  ["bottom", "Bottom"],
  ["onepiece", "Dress or set"],
  ["outerwear", "Layer"],
  ["footwear", "Shoes"],
  ["accessory", "Accessory"],
];

export function OutfitBuilder({ items, loggedIn, saved }: { items: BuilderItem[]; loggedIn: boolean; saved: { id: number; name: string; occasion: string | null; source: string; items: { slot: string; name: string; slug: string; image_src: string | null }[] }[] }) {
  const router = useRouter();
  const [gender, setGender] = useState("all");
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [activeSlot, setActiveSlot] = useState("top");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const visible = useMemo(() => items.filter((i) => i.slot === activeSlot && (gender === "all" || i.gender === gender || i.gender === "unisex")), [items, activeSlot, gender]);
  const chosen = SLOTS.flatMap(([slot]) => (picked[slot] ? [items.find((i) => i.id === picked[slot])!] : []));
  const total = chosen.reduce((a, b) => a + (b.price_paise ?? 0), 0);
  const conflict = picked.onepiece && (picked.top || picked.bottom);

  async function save() {
    setMsg(null);
    const res = await api("/api/outfits", { body: { name: name || "My outfit", items: Object.entries(picked).filter(([, id]) => id).map(([slot, productId]) => ({ slot, productId })) } });
    if (res.ok) {
      setMsg({ ok: true, text: "Outfit saved." });
      setPicked({});
      setName("");
      router.refresh();
    } else setMsg({ ok: false, text: res.error!.fields ? Object.values(res.error!.fields).join(" ") : res.error!.message });
  }

  return (
    <div className="grid gap-12">
      <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
        <section aria-label="Pick pieces" className="grid content-start gap-5">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Outfit slot">
            {SLOTS.map(([slot, label]) => (
              <button key={slot} type="button" role="tab" aria-selected={activeSlot === slot} className="chip aria-selected:border-ink aria-selected:bg-ink aria-selected:text-chalk" onClick={() => setActiveSlot(slot)}>
                {label}
                {picked[slot] ? " ✓" : ""}
              </button>
            ))}
            <label htmlFor="ob-gender" className="sr-only">
              Show items for
            </label>
            <select id="ob-gender" value={gender} onChange={(e) => setGender(e.target.value)} className="input ml-auto w-auto min-h-9">
              <option value="all">Everyone</option>
              <option value="women">Women</option>
              <option value="men">Men</option>
            </select>
          </div>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4" role="tabpanel">
            {visible.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  aria-pressed={picked[activeSlot] === i.id}
                  onClick={() => setPicked((p) => ({ ...p, [activeSlot]: p[activeSlot] === i.id ? 0 : i.id }))}
                  className={`block w-full rounded-md border-2 p-1 text-left ${picked[activeSlot] === i.id ? "border-ink" : "border-transparent hover:border-ink/20"}`}
                >
                  <div className="aspect-[4/5] overflow-hidden rounded bg-mist">{i.image_src && <img src={img(i.image_src)} alt="" className="size-full object-cover" loading="lazy" />}</div>
                  <span className="mt-2 block text-sm leading-tight">{i.name}</span>
                  <span className="block text-xs text-ink-soft">
                    {i.brand_name}
                    {i.price_paise ? `, ${formatPaise(i.price_paise)}` : ""}
                  </span>
                </button>
              </li>
            ))}
            {visible.length === 0 && <li className="col-span-full text-ink-soft">No pieces in this slot yet.</li>}
          </ul>
        </section>

        <aside aria-label="Your outfit" className="grid content-start gap-4 rounded-md bg-chalk p-5 lg:sticky lg:top-24">
          <h2 className="text-3xl">Your outfit</h2>
          {chosen.length === 0 ? (
            <p className="text-ink-soft">Pick at least one piece. Choose a slot above, then tap an item.</p>
          ) : (
            <ul className="grid gap-3">
              {chosen.map((c) => (
                <li key={c.id} className="flex items-center gap-3">
                  <div className="size-14 shrink-0 overflow-hidden rounded bg-mist">{c.image_src && <img src={img(c.image_src)} alt="" className="size-full object-cover" />}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{c.name}</p>
                    <p className="text-xs text-ink-soft">{SLOTS.find(([s]) => s === c.slot)?.[1]}</p>
                  </div>
                  <button type="button" aria-label={`Remove ${c.name}`} className="grid size-9 place-items-center rounded-full hover:bg-mist" onClick={() => setPicked((p) => ({ ...p, [c.slot]: 0 }))}>
                    <TrashIcon />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {conflict && <p className="text-sm text-madder">A dress or set usually replaces a separate top and bottom.</p>}
          <p className="flex justify-between border-t border-ink/15 pt-3">
            <span>Total</span>
            <span className="font-semibold">{formatPaise(total) ?? "—"}</span>
          </p>
          {loggedIn ? (
            <>
              <label htmlFor="ob-name" className="field-label">
                Outfit name
              </label>
              <input id="ob-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="input" placeholder="Friday dinner" />
              <button type="button" className="btn btn-primary" disabled={chosen.length === 0} onClick={save}>
                Save outfit
              </button>
            </>
          ) : (
            <Link href="/login?next=/outfit-builder" className="btn btn-primary">
              Log in to save outfits
            </Link>
          )}
          {msg && (
            <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-sm text-leaf" : "field-error"}>
              {msg.text}
            </p>
          )}
        </aside>
      </div>

      {loggedIn && (
        <section aria-labelledby="saved-outfits">
          <h2 id="saved-outfits" className="mb-6 text-4xl">
            Saved outfits
          </h2>
          {saved.length === 0 ? (
            <p className="text-ink-soft">Outfits you save here or from the stylist appear in this list.</p>
          ) : (
            <ul className="grid gap-8 md:grid-cols-2">
              {saved.map((o) => (
                <li key={o.id} className="grid gap-3 border-t border-ink/15 pt-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-2xl">{o.name}</h3>
                    <button
                      type="button"
                      className="text-sm underline"
                      onClick={async () => {
                        await api(`/api/outfits/${o.id}`, { method: "DELETE" });
                        router.refresh();
                      }}
                    >
                      Delete
                    </button>
                  </div>
                  <div className="flex gap-2">
                    {o.items.map((it) => (
                      <Link key={it.slug} href={`/products/${it.slug}`} className="w-20 overflow-hidden rounded bg-mist" title={it.name}>
                        {it.image_src && <img src={img(it.image_src)} alt={it.name} className="aspect-[4/5] size-full object-cover" loading="lazy" />}
                      </Link>
                    ))}
                  </div>
                  <p className="text-sm text-ink-soft">{o.source === "stylist" ? "From the stylist" : "Built by you"}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
