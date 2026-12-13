/**
 * Rule-based outfit composer. Works on REAL catalogue rows only — it never invents products.
 * An optional AI provider can rewrite the explanation text, but the item selection is here.
 */
import { splitTags } from "./format";

export type Slot = "top" | "bottom" | "onepiece" | "outerwear" | "footwear" | "accessory";

export interface StylistCandidate {
  id: number;
  name: string;
  slot: Slot;
  gender: "men" | "women" | "unisex";
  brand_name: string;
  brand_slug: string;
  price_paise: number | null;
  colors: string | null;
  style_tags: string;
  occasion_tags: string;
  popularity?: number;
  availability?: string;
}

export interface StylistRequest {
  occasion: string;
  gender: "men" | "women" | "unisex";
  budgetRupees: number;
  style?: string;
  colors: string[];
  brands: string[];
}

export interface OutfitSuggestion {
  title: string;
  items: { productId: number; slot: Slot; name: string; brand: string; price_paise: number }[];
  total_paise: number;
  score: number;
  reasons: string[];
}

const TEMPLATES: Record<string, Slot[][]> = {
  men: [
    ["top", "bottom", "footwear"],
    ["top", "bottom", "footwear", "outerwear"],
    ["top", "bottom", "footwear", "accessory"],
  ],
  women: [
    ["onepiece", "footwear"],
    ["top", "bottom", "footwear"],
    ["onepiece", "footwear", "accessory"],
    ["top", "bottom", "footwear", "outerwear"],
  ],
  unisex: [
    ["top", "bottom", "footwear"],
    ["top", "bottom", "footwear", "outerwear"],
  ],
};

const OCCASION_LABEL: Record<string, string> = {
  casual: "Easy weekend",
  office: "Boardroom ready",
  party: "After dark",
  wedding: "Celebration",
  date: "Date night",
  travel: "On the move",
  festive: "Festive edit",
  sport: "Active day",
};

export function scoreItem(c: StylistCandidate, req: StylistRequest): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];
  const occ = splitTags(c.occasion_tags);
  const styles = splitTags(c.style_tags);
  const colors = splitTags(c.colors).map((x) => x.toLowerCase());
  if (occ.includes(req.occasion)) {
    score += 3;
    reasons.push(`${c.name} is tagged for ${req.occasion}`);
  } else if (occ.length === 0) score += 0.5;
  if (req.style && styles.includes(req.style)) {
    score += 2;
    reasons.push(`${c.name} matches your ${req.style} style`);
  }
  const favColors = req.colors.map((x) => x.toLowerCase());
  if (favColors.some((fc) => colors.includes(fc))) {
    score += 1.5;
    reasons.push(`${c.name} comes in a colour you like`);
  }
  if (req.brands.includes(c.brand_slug)) {
    score += 1.5;
    reasons.push(`from ${c.brand_name}, one of your brands`);
  }
  if (c.availability === "out_of_stock") score -= 3;
  score += Math.min(1, (c.popularity ?? 0) / 100);
  return { score, reasons };
}

export function composeOutfits(candidates: StylistCandidate[], req: StylistRequest, maxOutfits = 3): OutfitSuggestion[] {
  const budget = req.budgetRupees * 100;
  const pool = candidates.filter(
    (c) => c.price_paise != null && c.price_paise <= budget && (c.gender === req.gender || c.gender === "unisex" || req.gender === "unisex"),
  );
  const scored = new Map<number, { score: number; reasons: string[] }>();
  for (const c of pool) scored.set(c.id, scoreItem(c, req));

  const bySlot = new Map<Slot, StylistCandidate[]>();
  for (const c of pool) {
    const list = bySlot.get(c.slot) ?? [];
    list.push(c);
    bySlot.set(c.slot, list);
  }
  for (const list of bySlot.values()) list.sort((a, b) => scored.get(b.id)!.score - scored.get(a.id)!.score);

  const combos: OutfitSuggestion[] = [];
  for (const template of TEMPLATES[req.gender] ?? TEMPLATES.unisex!) {
    const lists = template.map((s) => (bySlot.get(s) ?? []).slice(0, 6));
    if (lists.some((l) => l.length === 0)) continue;
    const walk = (i: number, chosen: StylistCandidate[], total: number) => {
      if (total > budget) return;
      if (i === lists.length) {
        const s = chosen.reduce((acc, c) => acc + scored.get(c.id)!.score, 0) / chosen.length;
        const reasons = chosen.flatMap((c) => scored.get(c.id)!.reasons).slice(0, 4);
        combos.push({
          title: OCCASION_LABEL[req.occasion] ?? "Your look",
          items: chosen.map((c) => ({ productId: c.id, slot: c.slot, name: c.name, brand: c.brand_name, price_paise: c.price_paise! })),
          total_paise: total,
          score: Math.round(s * 100) / 100,
          reasons,
        });
        return;
      }
      for (const c of lists[i]!) walk(i + 1, [...chosen, c], total + c.price_paise!);
    };
    walk(0, [], 0);
  }

  combos.sort((a, b) => b.score - a.score || a.total_paise - b.total_paise);
  // Diversity: avoid repeating the same product across suggestions.
  const picked: OutfitSuggestion[] = [];
  const used = new Set<number>();
  for (const c of combos) {
    if (picked.length >= maxOutfits) break;
    if (c.items.some((it) => used.has(it.productId))) continue;
    picked.push({ ...c, title: picked.length === 0 ? c.title : `${c.title} · option ${picked.length + 1}` });
    c.items.forEach((it) => used.add(it.productId));
  }
  // If diversity left us short, allow overlaps.
  for (const c of combos) {
    if (picked.length >= maxOutfits) break;
    if (!picked.includes(c) && !picked.some((p) => p.items.map((i) => i.productId).join() === c.items.map((i) => i.productId).join())) {
      picked.push({ ...c, title: `${c.title} · option ${picked.length + 1}` });
    }
  }
  return picked;
}
