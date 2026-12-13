import { z } from "zod";

const email = z.string().trim().toLowerCase().email("Enter a valid email").max(254);
const password = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(128)
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Include at least one letter and one number");

export const genderSchema = z.enum(["men", "women", "unisex"]);
export const fitPrefSchema = z.enum(["slim", "regular", "relaxed"]);

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  email,
  password,
  acceptTerms: z.union([z.literal(true), z.literal("on"), z.literal("true")], {
    errorMap: () => ({ message: "Please accept the Terms and Privacy Policy" }),
  }),
  turnstileToken: z.string().max(4096).optional(),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required").max(128),
  turnstileToken: z.string().max(4096).optional(),
});

const optCm = (min: number, max: number) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().min(min, `Must be ≥ ${min} cm`).max(max, `Must be ≤ ${max} cm`).nullable(),
  );

export const measurementsSchema = z.object({
  height_cm: optCm(80, 250),
  chest_cm: optCm(50, 200),
  waist_cm: optCm(40, 200),
  hip_cm: optCm(50, 220),
  shoulder_cm: optCm(25, 80),
  inseam_cm: optCm(40, 120),
  foot_length_cm: optCm(12, 35),
  fit_preference: fitPrefSchema.default("regular"),
});
export type MeasurementsInput = z.infer<typeof measurementsSchema>;

const strList = z.array(z.string().trim().min(1).max(40)).max(20);

export const profileSchema = z.object({
  display_name: z.string().trim().max(80).nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
  country: z.string().trim().length(2).toUpperCase().default("IN"),
  gender_pref: z.enum(["men", "women", "unisex", "all"]).default("all"),
  favorite_brands: strList.default([]),
  favorite_colors: strList.default([]),
  styles: strList.default([]),
  budget_max_rupees: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().positive().max(1_000_000).nullable()).default(null),
  photo_retention_hours: z.coerce.number().int().min(1).max(168).default(24),
  personalization: z.coerce.boolean().default(true),
  marketing_emails: z.coerce.boolean().default(false),
});

export const productQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  gender: genderSchema.optional(),
  category: z.string().trim().max(40).optional(),
  brand: z.string().trim().max(60).optional(),
  size: z.string().trim().max(10).optional(),
  color: z.string().trim().max(30).optional(),
  style: z.string().trim().max(30).optional(),
  occasion: z.string().trim().max(30).optional(),
  minPrice: z.coerce.number().int().min(0).max(10_000_000).optional(),
  maxPrice: z.coerce.number().int().min(0).max(10_000_000).optional(),
  sort: z.enum(["popular", "newest", "price_asc", "price_desc"]).default("popular"),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(60).default(24),
});
export type ProductQuery = z.infer<typeof productQuerySchema>;

export const wishlistSchema = z.object({ productId: z.coerce.number().int().positive() });

export const slotSchema = z.enum(["top", "bottom", "onepiece", "outerwear", "footwear", "accessory"]);
export const outfitSchema = z.object({
  name: z.string().trim().min(1).max(80),
  occasion: z.string().trim().max(40).optional(),
  source: z.enum(["manual", "stylist"]).default("manual"),
  items: z
    .array(z.object({ productId: z.coerce.number().int().positive(), slot: slotSchema }))
    .min(1, "Add at least one item")
    .max(6)
    .refine((items) => new Set(items.map((i) => i.slot)).size === items.length, "One item per slot"),
});

export const stylistSchema = z.object({
  occasion: z.enum(["casual", "office", "party", "wedding", "date", "travel", "festive", "sport"]),
  gender: genderSchema,
  budgetRupees: z.coerce.number().int().min(500).max(500_000),
  style: z.enum(["minimal", "classic", "street", "bohemian", "smart-casual", "traditional", "athleisure"]).optional(),
  colors: z.array(z.string().trim().max(20)).max(6).default([]),
  brands: z.array(z.string().trim().max(60)).max(6).default([]),
});
export type StylistInput = z.infer<typeof stylistSchema>;

export const sizeRequestSchema = z.object({
  productId: z.coerce.number().int().positive(),
  measurements: measurementsSchema.partial().optional(),
});

export const tryonCreateSchema = z.object({
  photoId: z.string().uuid(),
  productId: z.coerce.number().int().positive(),
});

export const contactSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email,
  topic: z.enum(["general", "brand-partnership", "privacy", "bug", "press"]),
  message: z.string().trim().min(10, "Please write at least 10 characters").max(4000),
  turnstileToken: z.string().max(4096).optional(),
});

export const newsletterSchema = z.object({ email });
