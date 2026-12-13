"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import { DownloadIcon, ShieldIcon, TrashIcon, UploadIcon } from "../icons";
import { img } from "@/lib/images";

export interface PickerProduct {
  id: number;
  name: string;
  brand_name: string;
  image_src: string | null;
}

type Job = { id: string; status: "queued" | "processing" | "succeeded" | "failed"; is_demo: number; error: string | null; resultUrl: string | null; product_name: string };
type Phase = "idle" | "uploading" | "processing" | "done" | "error";

export function ProductPicker({ products, value, onChange }: { products: PickerProduct[]; value: number | null; onChange: (id: number) => void }) {
  return (
    <fieldset>
      <legend className="field-label mb-3">Choose a piece</legend>
      <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
        {products.map((p) => (
          <label key={p.id} className={`relative w-28 shrink-0 cursor-pointer rounded-md border-2 p-1 ${value === p.id ? "border-ink" : "border-transparent"}`}>
            <input type="radio" name="product" value={p.id} checked={value === p.id} onChange={() => onChange(p.id)} className="sr-only" />
            <div className="aspect-[4/5] overflow-hidden rounded bg-mist">{p.image_src && <img src={img(p.image_src)} alt="" className="size-full object-cover" loading="lazy" />}</div>
            <span className="mt-1 line-clamp-2 block text-xs leading-tight">{p.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Downscale large photos in the browser (max 1600 px, JPEG) — faster uploads, smaller private storage. */
async function shrinkPhoto(photo: Blob): Promise<Blob> {
  if (photo.size < 1_500_000 || typeof createImageBitmap !== "function") return photo;
  try {
    const bmp = await createImageBitmap(photo);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.88));
    return out && out.size < photo.size ? out : photo;
  } catch {
    return photo;
  }
}

/** Shared pipeline: upload a photo (Blob) → create job → poll until done. Used by photo and camera try-on. */
export function useTryOnPipeline() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  async function poll(id: string, attempt = 0) {
    const res = await api<{ job: Job }>(`/api/tryon/${id}`);
    if (!res.ok) {
      setPhase("error");
      setError(res.error!.message);
      return;
    }
    setJob(res.data!.job);
    if (res.data!.job.status === "succeeded") setPhase("done");
    else if (res.data!.job.status === "failed") {
      setPhase("error");
      setError(res.data!.job.error ?? "Try-on failed. Please try a different photo.");
    } else if (attempt > 60) {
      setPhase("error");
      setError("This is taking longer than expected. Check back in a minute from your account page.");
    } else timer.current = setTimeout(() => poll(id, attempt + 1), Math.min(1500 + attempt * 250, 5000));
  }

  async function start(photo: Blob, productId: number) {
    setError(null);
    setJob(null);
    setPhase("uploading");
    const form = new FormData();
    form.set("photo", await shrinkPhoto(photo), "photo");
    form.set("consent", "true");
    const up = await api<{ id: string }>("/api/uploads", { form });
    if (!up.ok) {
      setPhase("error");
      setError(up.error!.message);
      return;
    }
    setPhase("processing");
    const created = await api<{ id: string }>("/api/tryon", { body: { photoId: up.data!.id, productId } });
    if (!created.ok) {
      setPhase("error");
      setError(created.error!.message);
      return;
    }
    await poll(created.data!.id);
  }

  async function remove() {
    if (!job) return;
    const res = await api(`/api/tryon/${job.id}`, { method: "DELETE" });
    if (res.ok) {
      setJob(null);
      setPhase("idle");
    } else setError(res.error!.message);
  }

  return { phase, job, error, start, remove, reset: () => { setPhase("idle"); setJob(null); setError(null); } };
}

export function TryOnResult({ pipeline }: { pipeline: ReturnType<typeof useTryOnPipeline> }) {
  const { phase, job, error } = pipeline;
  return (
    <div aria-live="polite" className="grid gap-4">
      {phase === "uploading" && <p className="text-ink-soft">Uploading your photo securely…</p>}
      {phase === "processing" && (
        <div className="grid gap-3">
          <div className="tape h-3 animate-pulse" aria-hidden="true" />
          <p className="text-ink-soft">Creating your try-on{job?.status === "queued" ? " (queued)" : ""}…</p>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-madder/40 bg-madder/5 p-3 text-sm text-madder">
          {error}
        </p>
      )}
      {phase === "done" && job?.resultUrl && (
        <figure className="grid gap-3">
          <div className="relative overflow-hidden rounded-md bg-mist">
            <img src={job.resultUrl} alt={`Try-on result for ${job.product_name}`} className="w-full" />
            {job.is_demo === 1 && <span className="demo-tag absolute left-3 top-3 bg-haldi text-ink">Demo result, not AI-generated</span>}
          </div>
          <figcaption className="text-sm text-ink-soft">
            {job.is_demo === 1
              ? "No try-on provider is connected yet, so this is a placeholder. Real results appear once a provider is configured."
              : "AI-generated preview. Colours and fit may differ from the real garment."}
          </figcaption>
          <div className="flex flex-wrap gap-3">
            <a href={`${job.resultUrl}?download=1`} className="btn btn-ghost" download>
              <DownloadIcon /> Download
            </a>
            <button type="button" className="btn btn-danger" onClick={pipeline.remove}>
              <TrashIcon /> Delete photo and result
            </button>
            <button type="button" className="btn btn-ghost" onClick={pipeline.reset}>
              Try another piece
            </button>
          </div>
        </figure>
      )}
    </div>
  );
}

export function TryOnStudio({ products, initialProductId, loggedIn, providerIsDemo, retentionHours }: { products: PickerProduct[]; initialProductId: number | null; loggedIn: boolean; providerIsDemo: boolean; retentionHours: number }) {
  const [productId, setProductId] = useState<number | null>(initialProductId ?? products[0]?.id ?? null);
  const [file, setFile] = useState<File | null>(null);

  const [consent, setConsent] = useState(false);
  const pipeline = useTryOnPipeline();

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  if (!loggedIn) {
    return (
      <div className="rounded-md border border-ink/15 bg-chalk p-8">
        <p className="text-lg">Log in to try pieces on. We need an account so only you can see your photos.</p>
        <div className="mt-5 flex gap-3">
          <Link href="/login?next=/try-on" className="btn btn-primary">
            Log in
          </Link>
          <Link href="/register" className="btn btn-ghost">
            Create account
          </Link>
        </div>
      </div>
    );
  }

  const busy = pipeline.phase === "uploading" || pipeline.phase === "processing";
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-2">
      <form
        className="grid min-w-0 content-start gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (file && productId && consent) void pipeline.start(file, productId);
        }}
      >
        {providerIsDemo && (
          <p className="rounded-md bg-haldi/30 p-3 text-sm">
            Demo mode: no virtual try-on provider is connected, so results are clearly-labelled placeholders, not AI images.
          </p>
        )}
        <div className="field">
          <span className="field-label">Your photo</span>
          <label className="grid cursor-pointer place-items-center gap-2 rounded-md border-2 border-dashed border-ink/25 bg-chalk p-6 text-center hover:border-ink">
            {preview ? <img src={preview} alt="Your selected photo" className="max-h-72 rounded object-contain" /> : <UploadIcon className="size-8" />}
            <span className="text-sm">{file ? file.name : "Choose a JPEG, PNG or WebP photo (max 8 MB)"}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <p className="field-hint">Stand facing the camera, full upper body visible, plain background, good light.</p>
        </div>
        <ProductPicker products={products} value={productId} onChange={setProductId} />
        <label className="flex items-start gap-3 rounded-md border border-ink/15 p-4 text-sm">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-4 accent-ink" />
          <span>
            I consent to StyleAI processing this photo to create a try-on image{providerIsDemo ? "" : ", including sending it to our try-on provider"}. It’s private to my account and deleted automatically after {retentionHours} hours, or sooner if I delete it.{" "}
            <Link href="/privacy#photos" className="underline">
              Photo privacy
            </Link>
          </span>
        </label>
        <button className="btn btn-primary justify-self-start" disabled={!file || !productId || !consent || busy}>
          {busy ? "Working…" : "Create try-on"}
        </button>
        <p className="flex items-center gap-2 text-sm text-ink-soft">
          <ShieldIcon /> Photos are stored in private storage and never shown publicly.
        </p>
      </form>
      <TryOnResult pipeline={pipeline} />
    </div>
  );
}
