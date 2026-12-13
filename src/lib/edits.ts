/** SEO landing pages ("edits") — each is a saved catalogue filter with its own URL, title and intro. */
export interface Edit {
  slug: string;
  title: string;
  intro: string;
  query: { q?: string; gender?: "men" | "women" | "unisex"; occasion?: string; category?: string; maxPrice?: number; minPrice?: number; style?: string; sort?: "popular" | "price_asc" | "price_desc" | "newest" };
}

export const EDITS: Edit[] = [
  { slug: "wedding-outfits-under-5000", title: "Wedding outfits under ₹5,000", intro: "Kurta sets, anarkalis, bandhgalas and juttis for sangeet to reception — all under ₹5,000.", query: { occasion: "wedding", maxPrice: 5000, sort: "price_desc" } },
  { slug: "festive-wear-for-women", title: "Festive wear for women", intro: "Diwali, Eid, Pongal or a family puja — ethnic and fusion pieces that feel like an occasion.", query: { gender: "women", occasion: "festive" } },
  { slug: "festive-wear-for-men", title: "Festive wear for men", intro: "Kurtas, Nehru collars and bandhgalas that work from puja to party.", query: { gender: "men", occasion: "festive" } },
  { slug: "office-wear-for-men", title: "Office wear for men", intro: "Shirts, trousers, blazers and shoes for a sharp five-day rotation.", query: { gender: "men", occasion: "office" } },
  { slug: "office-wear-for-women", title: "Office wear for women", intro: "Tailored trousers, shirts and easy dresses that go from desk to dinner.", query: { gender: "women", occasion: "office" } },
  { slug: "party-dresses", title: "Party dresses and tops", intro: "Satin, slips and statement tops for nights out.", query: { gender: "women", occasion: "party" } },
  { slug: "date-night-outfits", title: "Date night outfits", intro: "Relaxed but put-together pieces for dinner plans.", query: { occasion: "date" } },
  { slug: "college-outfits-under-1500", title: "College outfits under ₹1,500", intro: "Tees, tops and everyday basics that don’t stretch the budget.", query: { occasion: "casual", maxPrice: 1500, sort: "price_asc" } },
  { slug: "travel-outfits", title: "Travel outfits", intro: "Comfortable layers, easy trousers and shoes you can walk all day in.", query: { occasion: "travel" } },
  { slug: "linen-for-summer", title: "Linen for Indian summers", intro: "Breathable shirts, trousers and kurtas for hot, humid days.", query: { q: "linen" } },
  { slug: "gym-and-running-wear", title: "Gym and running wear", intro: "Training tees, tops and running shoes.", query: { occasion: "sport" } },
  { slug: "jeans-under-3000", title: "Jeans under ₹3,000", intro: "Straight, tapered, wide-leg and mom-fit denim under ₹3,000.", query: { category: "jeans", maxPrice: 3000, sort: "price_asc" } },
];

export function getEdit(slug: string): Edit | undefined {
  return EDITS.find((e) => e.slug === slug);
}
