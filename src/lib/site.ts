export const SITE = {
  name: "StyleAI",
  url: process.env.APP_URL ?? "https://minalstyleai.neetpaths.com",
  description:
    "StyleAI brings clothing from many brands into one place. Try pieces on virtually, get a size recommendation from your measurements, and buy directly from the retailer.",
  email: "hello@styleai.example",
};

export const NAV = [
  { href: "/men", label: "Men" },
  { href: "/women", label: "Women" },
  { href: "/unisex", label: "Unisex" },
  { href: "/brands", label: "Brands" },
  { href: "/try-on", label: "Try on" },
  { href: "/stylist", label: "Stylist" },
];

export const OCCASIONS = [
  { key: "office", label: "Office" },
  { key: "wedding", label: "Wedding" },
  { key: "party", label: "Party" },
  { key: "casual", label: "Weekend" },
  { key: "festive", label: "Festive" },
  { key: "travel", label: "Travel" },
  { key: "date", label: "Date night" },
  { key: "sport", label: "Active" },
] as const;

export const BUDGETS = [
  { max: 1500, label: "Under ₹1,500" },
  { max: 3000, label: "Under ₹3,000" },
  { max: 5000, label: "Under ₹5,000" },
  { min: 5000, label: "₹5,000 and up" },
] as const;
