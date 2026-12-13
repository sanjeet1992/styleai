"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api-client";
import { TapeIcon } from "../icons";

interface SizeResult {
  status: "ok" | "insufficient_data" | "out_of_range" | "no_chart";
  size: string | null;
  alternative: string | null;
  confidence: "high" | "medium" | "low" | null;
  explanation: string[];
  limitations: string[];
  chartIsDemo: boolean;
  usedSavedMeasurements: boolean;
}

const FIELDS: Record<string, [string, string][]> = {
  top: [["chest_cm", "Chest"], ["shoulder_cm", "Shoulder"], ["waist_cm", "Waist"]],
  outerwear: [["chest_cm", "Chest"], ["shoulder_cm", "Shoulder"]],
  bottom: [["waist_cm", "Waist"], ["hip_cm", "Hip"], ["inseam_cm", "Inseam"]],
  onepiece: [["chest_cm", "Bust/chest"], ["waist_cm", "Waist"], ["hip_cm", "Hip"]],
  footwear: [["foot_length_cm", "Foot length"]],
};

export function SizeTool({ productId, slot, loggedIn }: { productId: number; slot: string; loggedIn: boolean }) {
  const fields = FIELDS[slot];
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SizeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!fields) return null;

  async function run(measurements?: Record<string, string>) {
    setBusy(true);
    setError(null);
    const res = await api<SizeResult>("/api/size", { body: { productId, measurements } });
    setBusy(false);
    if (res.ok) setResult(res.data!);
    else setError(res.error!.message);
  }

  return (
    <section aria-labelledby="size-tool" className="rounded-md border border-ink/15 bg-chalk p-5">
      <div className="flex items-center gap-3">
        <TapeIcon />
        <h2 id="size-tool" className="font-sans text-base font-semibold">
          Find my size
        </h2>
      </div>
      {!open && !result && (
        <div className="mt-3 flex flex-wrap gap-2">
          {loggedIn && (
            <button type="button" className="btn btn-primary min-h-10" onClick={() => run()} disabled={busy}>
              Use my saved measurements
            </button>
          )}
          <button type="button" className="btn btn-ghost min-h-10" onClick={() => setOpen(true)}>
            Enter measurements
          </button>
        </div>
      )}
      {open && (
        <form
          className="mt-4 grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(Array.from(new FormData(e.currentTarget).entries()).filter(([, v]) => v !== "")) as Record<string, string>;
            void run(data);
          }}
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {fields.map(([name, label]) => (
              <div key={name} className="field">
                <label htmlFor={`sz-${name}`} className="field-label">
                  {label} (cm)
                </label>
                <input id={`sz-${name}`} name={name} type="number" step="0.5" inputMode="decimal" className="input" />
              </div>
            ))}
            <div className="field">
              <label htmlFor="sz-fit" className="field-label">
                Fit I like
              </label>
              <select id="sz-fit" name="fit_preference" className="input" defaultValue="regular">
                <option value="slim">Snug</option>
                <option value="regular">Regular</option>
                <option value="relaxed">Roomy</option>
              </select>
            </div>
          </div>
          <button className="btn btn-primary min-h-10 justify-self-start" disabled={busy}>
            {busy ? "Checking…" : "Get my size"}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="field-error mt-3">
          {error}
        </p>
      )}
      {result && (
        <div className="mt-4" role="status">
          {result.status === "ok" ? (
            <div className="flex items-baseline gap-4">
              <p className="font-display text-5xl">{result.size}</p>
              <p className="text-sm">
                {result.confidence === "high" ? "Good match" : result.confidence === "medium" ? "Likely match" : "Rough guide only"}
                {result.alternative ? `, or try ${result.alternative}` : ""}
              </p>
            </div>
          ) : (
            <p className="font-medium">{result.status === "no_chart" ? "No size chart for this item yet." : result.status === "out_of_range" ? "Outside this brand’s chart." : "We need a measurement first."}</p>
          )}
          <ul className="mt-2 grid gap-1 text-sm text-ink-soft">
            {result.explanation.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer underline">How reliable is this?</summary>
            <ul className="mt-2 grid list-disc gap-1 pl-5 text-ink-soft">
              {result.limitations.map((x) => (
                <li key={x}>{x}</li>
              ))}
              {result.chartIsDemo && <li>This product uses a demo size chart, not a real brand chart.</li>}
            </ul>
          </details>
          <div className="mt-3 flex gap-4 text-sm">
            <button type="button" className="underline" onClick={() => { setResult(null); setOpen(true); }}>
              Try other measurements
            </button>
            {!loggedIn && (
              <Link href="/register" className="underline">
                Save measurements for next time
              </Link>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
