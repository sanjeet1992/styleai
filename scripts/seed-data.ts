/**
 * DEMO CATALOGUE — fictional brands, sample prices, generated placeholder images.
 * Every row is flagged is_demo = 1 and shown with a "Demo" label in the UI.
 * No real retailer prices, stock or affiliate URLs are included.
 */
export const DEMO_BRANDS = [
  { slug: "kora-atelier", name: "Kora Atelier", country: "IN", featured: 1, description: "Fictional demo label — quiet, considered wardrobe staples in natural fibres." },
  { slug: "saltmarsh-denim", name: "Saltmarsh Denim", country: "IN", featured: 1, description: "Fictional demo label — rigid and stretch denim with a workwear soul." },
  { slug: "veda-loom", name: "Veda Loom", country: "IN", featured: 1, description: "Fictional demo label — contemporary ethnic wear in handloom-inspired textures." },
  { slug: "northbound-supply", name: "Northbound Supply", country: "IN", featured: 0, description: "Fictional demo label — outerwear and layering for city commutes." },
  { slug: "halcyon-active", name: "Halcyon Active", country: "IN", featured: 1, description: "Fictional demo label — performance sportswear and athleisure." },
  { slug: "petrichor-studio", name: "Petrichor Studio", country: "IN", featured: 0, description: "Fictional demo label — occasion dresses, separates and accessories." },
];

export const CATEGORIES: [slug: string, name: string, slot: string][] = [
  ["t-shirts", "T-shirts", "top"],
  ["shirts", "Shirts", "top"],
  ["tops", "Tops", "top"],
  ["hoodies", "Hoodies", "top"],
  ["jeans", "Jeans", "bottom"],
  ["trousers", "Trousers", "bottom"],
  ["skirts", "Skirts", "bottom"],
  ["dresses", "Dresses", "onepiece"],
  ["ethnic-wear", "Ethnic Wear", "onepiece"],
  ["jackets", "Jackets", "outerwear"],
  ["formal-wear", "Formal Wear", "outerwear"],
  ["sportswear", "Sportswear", "top"],
  ["casual-wear", "Casual Wear", "top"],
  ["shoes", "Shoes", "footwear"],
  ["accessories", "Accessories", "accessory"],
];

type G = "men" | "women" | "unisex";
// name, brand, category, gender, price ₹ (sample), original ₹|null, fit, styles, occasions, colors, sizes
export type DemoProduct = [string, string, string, G, number, number | null, string, string, string, string[], string[]];

const TOP = ["XS", "S", "M", "L", "XL", "XXL"];
const MW = ["28", "30", "32", "34", "36", "38"];
const SH = ["UK6", "UK7", "UK8", "UK9", "UK10"];
const FREE = ["Free"];

export const DEMO_PRODUCTS: DemoProduct[] = [
  ["Organic Cotton Crew Tee", "kora-atelier", "t-shirts", "men", 1299, null, "regular", "minimal,classic", "casual,travel", ["Ivory", "Black", "Sage"], TOP],
  ["Heavyweight Boxy Tee", "kora-atelier", "t-shirts", "unisex", 1499, 1899, "oversized", "street,minimal", "casual", ["Charcoal", "Sand"], TOP],
  ["Linen Camp Collar Shirt", "kora-atelier", "shirts", "men", 2799, null, "relaxed", "minimal,smart-casual", "casual,date,travel", ["Sand", "White"], TOP],
  ["Oxford Button-Down Shirt", "northbound-supply", "shirts", "men", 2499, 2999, "slim", "classic,smart-casual", "office,date", ["Sky Blue", "White"], TOP],
  ["Poplin Office Shirt", "petrichor-studio", "shirts", "women", 2299, null, "regular", "classic", "office", ["White", "Blush"], TOP],
  ["Ribbed Square-Neck Top", "petrichor-studio", "tops", "women", 1199, 1499, "slim", "minimal", "casual,date,party", ["Black", "Rust"], TOP],
  ["Satin Cowl Top", "petrichor-studio", "tops", "women", 1899, null, "regular", "classic", "party,date", ["Champagne", "Emerald"], TOP],
  ["Cropped Cotton Cardigan Top", "kora-atelier", "tops", "women", 1699, null, "regular", "minimal,bohemian", "casual,travel", ["Oat", "Sage"], TOP],
  ["Brushed Fleece Hoodie", "halcyon-active", "hoodies", "unisex", 2199, 2799, "relaxed", "street,athleisure", "casual,travel,sport", ["Grey Melange", "Black"], TOP],
  ["Zip-Through Hoodie", "northbound-supply", "hoodies", "men", 2599, null, "regular", "street", "casual,travel", ["Olive", "Navy"], TOP],
  ["Selvedge Straight Jeans", "saltmarsh-denim", "jeans", "men", 3499, 4299, "regular", "classic,street", "casual,date,travel", ["Indigo"], MW],
  ["Tapered Stretch Jeans", "saltmarsh-denim", "jeans", "men", 2799, null, "slim", "smart-casual", "casual,office,date", ["Black", "Mid Blue"], MW],
  ["High-Rise Wide-Leg Jeans", "saltmarsh-denim", "jeans", "women", 2999, 3599, "relaxed", "street,bohemian", "casual,travel", ["Light Wash", "Indigo"], MW],
  ["Mom Fit Jeans", "saltmarsh-denim", "jeans", "women", 2599, null, "regular", "classic,street", "casual,date", ["Mid Blue"], MW],
  ["Pleated Wool-Blend Trousers", "northbound-supply", "trousers", "men", 3299, null, "regular", "classic,smart-casual", "office,wedding,date", ["Charcoal", "Camel"], MW],
  ["Relaxed Linen Trousers", "kora-atelier", "trousers", "unisex", 2499, null, "relaxed", "minimal,bohemian", "casual,travel", ["Sand", "Olive"], MW],
  ["Tailored Cigarette Trousers", "petrichor-studio", "trousers", "women", 2699, 3199, "slim", "classic", "office,party", ["Black", "Navy"], MW],
  ["Pleated Midi Skirt", "petrichor-studio", "skirts", "women", 2199, null, "regular", "classic,bohemian", "office,date,party", ["Olive", "Black"], TOP],
  ["Denim Mini Skirt", "saltmarsh-denim", "skirts", "women", 1799, null, "slim", "street", "casual,party", ["Light Wash"], TOP],
  ["Wrap Midi Dress", "petrichor-studio", "dresses", "women", 3299, 3999, "regular", "classic,bohemian", "date,party,wedding", ["Terracotta", "Navy"], TOP],
  ["Slip Satin Dress", "petrichor-studio", "dresses", "women", 3799, null, "slim", "minimal", "party,date", ["Champagne", "Black"], TOP],
  ["Tiered Cotton Sundress", "kora-atelier", "dresses", "women", 2499, null, "relaxed", "bohemian", "casual,travel", ["White", "Mustard"], TOP],
  ["Handloom Cotton Kurta Set", "veda-loom", "ethnic-wear", "women", 3999, 4999, "regular", "traditional", "festive,wedding", ["Indigo", "Rani Pink"], TOP],
  ["Chanderi Anarkali", "veda-loom", "ethnic-wear", "women", 5499, null, "regular", "traditional", "wedding,festive,party", ["Emerald", "Ivory"], TOP],
  ["Linen Nehru-Collar Kurta", "veda-loom", "ethnic-wear", "men", 2999, null, "regular", "traditional,minimal", "festive,wedding", ["Ivory", "Mustard"], TOP],
  ["Silk-Blend Bandhgala Set", "veda-loom", "ethnic-wear", "men", 8999, 10999, "slim", "traditional,classic", "wedding,festive", ["Midnight Blue", "Wine"], TOP],
  ["Waxed Cotton Field Jacket", "northbound-supply", "jackets", "men", 5999, null, "regular", "classic,street", "travel,casual", ["Olive", "Navy"], TOP],
  ["Cropped Denim Jacket", "saltmarsh-denim", "jackets", "women", 3299, null, "regular", "street,classic", "casual,travel", ["Mid Blue"], TOP],
  ["Packable Rain Shell", "halcyon-active", "jackets", "unisex", 3999, 4999, "relaxed", "athleisure,minimal", "travel,sport", ["Black", "Rust"], TOP],
  ["Unstructured Linen Blazer", "northbound-supply", "formal-wear", "men", 6999, null, "regular", "smart-casual,classic", "office,date,wedding", ["Sand", "Navy"], TOP],
  ["Single-Breasted Blazer", "petrichor-studio", "formal-wear", "women", 5999, 6999, "regular", "classic", "office,party", ["Black", "Camel"], TOP],
  ["Dri-Tech Running Tee", "halcyon-active", "sportswear", "men", 1499, null, "slim", "athleisure", "sport", ["Black", "Electric Blue"], TOP],
  ["Seamless Training Top", "halcyon-active", "sportswear", "women", 1699, 1999, "slim", "athleisure", "sport", ["Black", "Sage"], TOP],
  ["Everyday Polo", "kora-atelier", "casual-wear", "men", 1799, null, "regular", "classic,smart-casual", "casual,office,travel", ["Navy", "White", "Bottle Green"], TOP],
  ["Leather Court Sneakers", "northbound-supply", "shoes", "unisex", 4499, 5499, "regular", "minimal,street", "casual,travel,date", ["White"], SH],
  ["Suede Chelsea Boots", "northbound-supply", "shoes", "men", 5999, null, "regular", "classic", "date,office,wedding", ["Tan", "Black"], SH],
  ["Block-Heel Mules", "petrichor-studio", "shoes", "women", 2999, null, "regular", "classic,minimal", "party,date,office", ["Black", "Nude"], SH],
  ["Embroidered Juttis", "veda-loom", "shoes", "unisex", 1999, null, "regular", "traditional", "wedding,festive", ["Gold", "Maroon"], SH],
  ["Cushioned Trail Runners", "halcyon-active", "shoes", "unisex", 4999, 5999, "regular", "athleisure", "sport,travel", ["Grey", "Black"], SH],
  ["Canvas Tote Bag", "kora-atelier", "accessories", "unisex", 1299, null, "regular", "minimal", "casual,travel", ["Natural", "Black"], FREE],
  ["Leather Belt", "northbound-supply", "accessories", "men", 1499, null, "regular", "classic", "office,wedding,date", ["Tan", "Black"], FREE],
  ["Mini Crossbody Bag", "petrichor-studio", "accessories", "women", 2499, 2999, "regular", "classic,minimal", "party,date,casual", ["Black", "Cream"], FREE],
  ["Woven Silk Stole", "veda-loom", "accessories", "women", 1999, null, "regular", "traditional,bohemian", "wedding,festive", ["Rani Pink", "Gold"], FREE],
];

/** Demo size charts in cm — representative ranges, NOT copied from any real brand. */
export const CHARTS = {
  menTop: [
    { size: "XS", chest: [84, 89], waist: [70, 75], shoulder: [40, 42] },
    { size: "S", chest: [89, 94], waist: [75, 80], shoulder: [42, 44] },
    { size: "M", chest: [94, 100], waist: [80, 86], shoulder: [44, 46] },
    { size: "L", chest: [100, 106], waist: [86, 92], shoulder: [46, 48] },
    { size: "XL", chest: [106, 112], waist: [92, 98], shoulder: [48, 50] },
    { size: "XXL", chest: [112, 118], waist: [98, 106], shoulder: [50, 52] },
  ],
  womenTop: [
    { size: "XS", chest: [78, 82], waist: [60, 64], hip: [86, 90] },
    { size: "S", chest: [82, 86], waist: [64, 68], hip: [90, 94] },
    { size: "M", chest: [86, 91], waist: [68, 73], hip: [94, 99] },
    { size: "L", chest: [91, 97], waist: [73, 79], hip: [99, 105] },
    { size: "XL", chest: [97, 103], waist: [79, 85], hip: [105, 111] },
    { size: "XXL", chest: [103, 110], waist: [85, 92], hip: [111, 118] },
  ],
  bottoms: [
    { size: "28", waist: [70, 73], hip: [88, 92], inseam: [76, 80] },
    { size: "30", waist: [75, 78], hip: [92, 96], inseam: [77, 81] },
    { size: "32", waist: [80, 83], hip: [96, 100], inseam: [78, 82] },
    { size: "34", waist: [85, 88], hip: [100, 104], inseam: [79, 83] },
    { size: "36", waist: [90, 94], hip: [104, 108], inseam: [80, 84] },
    { size: "38", waist: [95, 99], hip: [108, 112], inseam: [80, 84] },
  ],
  shoes: [
    { size: "UK6", foot: [24.0, 24.6] },
    { size: "UK7", foot: [24.7, 25.4] },
    { size: "UK8", foot: [25.5, 26.2] },
    { size: "UK9", foot: [26.3, 27.0] },
    { size: "UK10", foot: [27.1, 27.8] },
  ],
};
