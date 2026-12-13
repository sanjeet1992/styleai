/**
 * Smart size recommendation — deterministic, explainable, no photo-based body measurement.
 * Inputs: brand/product size chart (body measurement ranges in cm), user-entered measurements,
 * user fit preference and the garment's own fit type.
 */
export type Dimension = "chest" | "waist" | "hip" | "shoulder" | "inseam" | "foot";
export type FitPreference = "slim" | "regular" | "relaxed";
export type GarmentFit = "slim" | "regular" | "relaxed" | "oversized";

export interface SizeChartRow {
  size: string;
  chest?: [number, number];
  waist?: [number, number];
  hip?: [number, number];
  shoulder?: [number, number];
  inseam?: [number, number];
  foot?: [number, number];
}

export interface UserMeasurements {
  chest_cm?: number | null;
  waist_cm?: number | null;
  hip_cm?: number | null;
  shoulder_cm?: number | null;
  inseam_cm?: number | null;
  foot_length_cm?: number | null;
}

export interface SizeRecommendation {
  status: "ok" | "insufficient_data" | "out_of_range" | "no_chart";
  size: string | null;
  alternative: string | null;
  confidence: "high" | "medium" | "low" | null;
  explanation: string[];
  limitations: string[];
  perSize: { size: string; score: number }[];
}

const DIM_TO_FIELD: Record<Dimension, keyof UserMeasurements> = {
  chest: "chest_cm",
  waist: "waist_cm",
  hip: "hip_cm",
  shoulder: "shoulder_cm",
  inseam: "inseam_cm",
  foot: "foot_length_cm",
};

/** Which measurements matter most for each garment slot. */
const PRIMARY: Record<string, Dimension[]> = {
  top: ["chest", "shoulder", "waist"],
  outerwear: ["chest", "shoulder"],
  bottom: ["waist", "hip", "inseam"],
  onepiece: ["chest", "waist", "hip"],
  footwear: ["foot"],
  accessory: [],
};

const LIMITATIONS = [
  "Based only on the measurements you entered and this brand's published chart — not on your photo.",
  "Fabric stretch, shrinkage and personal taste can change how a size feels. Check the retailer's return policy.",
];

/** Negative = smaller, positive = bigger. A shift of the target point inside each size range. */
function fitBias(pref: FitPreference, garment: GarmentFit): number {
  const prefBias = pref === "slim" ? -0.25 : pref === "relaxed" ? 0.25 : 0;
  // A garment designed oversized already has ease built-in, so lean one notch smaller.
  const garmentBias = garment === "oversized" ? -0.3 : garment === "slim" ? 0.15 : 0;
  return prefBias + garmentBias;
}

/**
 * Score a body measurement against a size range. 1.0 = at the (bias-adjusted) sweet spot,
 * decreasing linearly; values outside the range get a penalty proportional to distance.
 */
export function scoreDimension(value: number, [min, max]: [number, number], bias = 0): number {
  const width = Math.max(max - min, 1);
  // slim preference → body near the TOP of a size's range scores best (garment sits snug)
  const target = min + width * (0.5 - bias);
  const halfWidth = width / 2;
  const raw = 1 - 0.6 * (Math.abs(value - target) / halfWidth);
  const outsidePenalty = value < min || value > max ? 0.15 : 0;
  return Math.max(0, Math.min(1, raw) - outsidePenalty);
}

export function recommendSize(
  chart: SizeChartRow[] | null,
  m: UserMeasurements,
  slot: string,
  pref: FitPreference = "regular",
  garmentFit: GarmentFit = "regular",
): SizeRecommendation {
  const base = { size: null, alternative: null, confidence: null, perSize: [] as { size: string; score: number }[] };
  if (!chart || chart.length === 0) {
    return { ...base, status: "no_chart", explanation: ["This product has no size chart yet, so we can't recommend a size."], limitations: LIMITATIONS };
  }
  const dims = (PRIMARY[slot] ?? ["chest", "waist", "hip"]).filter((d) => chart.some((r) => r[d]));
  const usable = dims.filter((d) => typeof m[DIM_TO_FIELD[d]] === "number");
  if (dims.length === 0 || usable.length === 0) {
    const need = dims.length ? dims.join(", ") : "chest, waist or hip";
    return { ...base, status: "insufficient_data", explanation: [`Add your ${need} measurement(s) to get a recommendation.`], limitations: LIMITATIONS };
  }

  const bias = fitBias(pref, garmentFit);
  const weights = usable.map((_, i) => (i === 0 ? 2 : 1)); // first listed dimension is dominant
  const totalW = weights.reduce((a, b) => a + b, 0);

  const perSize = chart.map((row) => {
    let s = 0;
    usable.forEach((d, i) => {
      const range = row[d];
      const v = m[DIM_TO_FIELD[d]] as number;
      s += (range ? scoreDimension(v, range, bias) : 0.3) * (weights[i] ?? 1);
    });
    return { size: row.size, score: Math.round((s / totalW) * 100) / 100 };
  });
  const ranked = [...perSize].sort((a, b) => b.score - a.score);
  const best = ranked[0]!;
  const second = ranked[1];

  if (best.score < 0.25) {
    return {
      ...base,
      perSize,
      status: "out_of_range",
      explanation: ["Your measurements fall outside this brand's chart. Try another brand or check the retailer's extended sizes."],
      limitations: LIMITATIONS,
    };
  }

  const missing = dims.filter((d) => !usable.includes(d));
  const margin = second ? best.score - second.score : 1;
  let confidence: "high" | "medium" | "low" = best.score >= 0.75 && margin >= 0.1 ? "high" : best.score >= 0.5 ? "medium" : "low";
  if (missing.length > 0 && confidence === "high") confidence = "medium";

  const explanation: string[] = [];
  const bestRow = chart.find((r) => r.size === best.size)!;
  for (const d of usable) {
    const r = bestRow[d];
    const v = m[DIM_TO_FIELD[d]] as number;
    if (r) {
      const where = v < r[0] ? "below" : v > r[1] ? "above" : "within";
      explanation.push(`Your ${d} (${v} cm) is ${where} the ${best.size} range of ${r[0]}–${r[1]} cm.`);
    }
  }
  if (pref !== "regular") explanation.push(`Adjusted for your ${pref} fit preference.`);
  if (garmentFit === "oversized") explanation.push("This piece is cut oversized, so we leaned toward your true size rather than sizing up.");
  if (missing.length) explanation.push(`Adding your ${missing.join(", ")} would improve accuracy.`);

  const alternative = second && margin < 0.15 ? second.size : null;
  if (alternative) explanation.push(`You're between sizes — ${alternative} is a close alternative.`);

  return { status: "ok", size: best.size, alternative, confidence, explanation, limitations: LIMITATIONS, perSize };
}

/** Parse and sanity-check a chart_json column. Returns null for malformed data. */
export function parseChart(json: string | null | undefined): SizeChartRow[] | null {
  if (!json) return null;
  try {
    const data = JSON.parse(json) as unknown;
    if (!Array.isArray(data)) return null;
    const rows: SizeChartRow[] = [];
    for (const r of data) {
      if (!r || typeof r !== "object" || typeof (r as { size?: unknown }).size !== "string") return null;
      const row: SizeChartRow = { size: (r as { size: string }).size };
      for (const d of Object.keys(DIM_TO_FIELD) as Dimension[]) {
        const v = (r as Record<string, unknown>)[d];
        if (v === undefined) continue;
        if (!Array.isArray(v) || v.length !== 2 || typeof v[0] !== "number" || typeof v[1] !== "number" || v[0] > v[1]) return null;
        row[d] = [v[0], v[1]];
      }
      rows.push(row);
    }
    return rows;
  } catch {
    return null;
  }
}
