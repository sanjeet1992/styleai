"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MediaPipeBodyTracker, drawGarment, poseReady, supportsAr, type BodyTracker } from "@/lib/ar/body-tracker";
import { img } from "@/lib/images";
import { CameraIcon, DownloadIcon } from "../icons";
import { ProductPicker, TryOnResult, useTryOnPipeline, type PickerProduct } from "./tryon-studio";

export interface ArProduct extends PickerProduct {
  category_slug: string;
  ar_overlay_src: string | null;
}

type CamState = "off" | "asking" | "on" | "denied" | "unsupported" | "error";
type Tracking = "idle" | "loading" | "searching" | "tracking" | "unavailable";

export function CameraTryOn({ products, loggedIn, providerIsDemo }: { products: ArProduct[]; loggedIn: boolean; providerIsDemo: boolean }) {
  const arProducts = products.filter((p) => p.ar_overlay_src && supportsAr(p.category_slug));
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackerRef = useRef<BodyTracker | null>(null);
  const rafRef = useRef<number>(0);
  const garmentRef = useRef<HTMLImageElement | null>(null);
  const productRef = useRef<ArProduct | undefined>(undefined);
  const [cam, setCam] = useState<CamState>("off");
  const [tracking, setTracking] = useState<Tracking>("idle");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [productId, setProductId] = useState<number | null>(arProducts[0]?.id ?? null);
  const [consent, setConsent] = useState(false);
  const pipeline = useTryOnPipeline();
  const product = arProducts.find((p) => p.id === productId);

  // Keep the render loop's view of the selected garment current without restarting it.
  useEffect(() => {
    productRef.current = product;
    if (!product?.ar_overlay_src) return;
    const image = new Image();
    image.src = img(product.ar_overlay_src)!;
    image.onload = () => (garmentRef.current = image);
  }, [product]);

  function stop() {
    cancelAnimationFrame(rafRef.current);
    trackerRef.current?.stop();
    trackerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCam("off");
    setTracking("idle");
  }
  useEffect(() => stop, []);

  function loop() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const tracker = trackerRef.current;
    if (!video || !canvas || !tracker) return;
    if (video.videoWidth && (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }
    const g = canvas.getContext("2d");
    if (g) {
      g.clearRect(0, 0, canvas.width, canvas.height);
      const pose = tracker.detect(video, performance.now());
      const p = productRef.current;
      const ready = !!p && poseReady(pose, p.category_slug);
      setTracking((t) => (ready ? "tracking" : t === "loading" ? t : "searching"));
      if (ready && pose && garmentRef.current && p) drawGarment(g, garmentRef.current, pose, p.category_slug, canvas.width, canvas.height);
    }
    rafRef.current = requestAnimationFrame(loop);
  }

  async function startCamera(mode = facing) {
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
      setCam("unsupported");
      return;
    }
    setCam("asking");
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      streamRef.current = stream;
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();
      setCam("on");
      if (!trackerRef.current) {
        setTracking("loading");
        const tracker = new MediaPipeBodyTracker();
        try {
          await tracker.load();
          trackerRef.current = tracker;
          setTracking("searching");
        } catch (e) {
          console.error("[ar] tracker failed to load", e);
          setTracking("unavailable");
          return;
        }
      }
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(loop);
    } catch (e) {
      const name = (e as DOMException).name;
      setCam(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "error");
    }
  }

  /** Save the AR preview (video + garment) to the device. Nothing is uploaded. */
  async function savePreview() {
    const video = videoRef.current;
    const overlay = canvasRef.current;
    if (!video || !overlay) return;
    const c = document.createElement("canvas");
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    const g = c.getContext("2d")!;
    if (facing === "user") {
      g.translate(c.width, 0);
      g.scale(-1, 1);
    }
    g.drawImage(video, 0, 0);
    g.drawImage(overlay, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = "rgba(28,36,82,.75)";
    g.fillRect(0, c.height - 36, c.width, 36);
    g.fillStyle = "#fff";
    g.font = "16px sans-serif";
    g.fillText("StyleAI AR preview — illustrative overlay, not a photo of the real garment", 12, c.height - 13);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.9));
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "styleai-ar-preview.jpg";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /** Send one frame (without the overlay) to the photo try-on pipeline. */
  async function sendSnapshot() {
    const v = videoRef.current;
    if (!v || !productId) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const g = c.getContext("2d")!;
    if (facing === "user") {
      g.translate(c.width, 0);
      g.scale(-1, 1);
    }
    g.drawImage(v, 0, 0);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.9));
    if (blob) await pipeline.start(blob, productId);
  }

  const mirror = facing === "user" ? "-scale-x-100" : "";
  const statusText: Record<Tracking, string> = {
    idle: "",
    loading: "Loading body tracking…",
    searching: "Step back until your shoulders and hips are in the frame.",
    tracking: `Wearing ${product?.name ?? "the selected piece"}. Move around — it follows you.`,
    unavailable: "Body tracking isn’t supported on this browser. Try Chrome or Safari on a recent phone, or upload a photo instead.",
  };

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.1fr_1fr]">
      <div className="grid content-start gap-4">
        <div className="relative mx-auto aspect-[3/4] max-h-[78vh] w-full overflow-hidden rounded-md bg-ink sm:aspect-[4/3] lg:aspect-[3/4]">
          <video ref={videoRef} playsInline muted className={`absolute inset-0 size-full object-cover ${mirror} ${cam === "on" ? "" : "invisible"}`} />
          <canvas ref={canvasRef} aria-hidden="true" className={`pointer-events-none absolute inset-0 size-full object-cover ${mirror} ${cam === "on" ? "" : "invisible"}`} />
          {cam === "on" && (
            <div className="absolute inset-x-3 top-3 flex flex-wrap items-center gap-2">
              <span className="demo-tag bg-chalk">AR preview · illustrative overlay</span>
              {tracking === "tracking" && <span className="demo-tag bg-haldi text-ink">Tracking</span>}
            </div>
          )}
          {cam === "on" && tracking !== "tracking" && tracking !== "idle" && (
            <p role="status" data-tracking={tracking} className="absolute inset-x-3 bottom-3 rounded bg-ink/80 p-3 text-sm text-chalk">
              {statusText[tracking]}
            </p>
          )}
          {cam !== "on" && (
            <div className="absolute inset-0 grid place-items-center p-8 text-center text-chalk">
              <div className="grid max-w-sm justify-items-center gap-4">
                <CameraIcon className="size-10" />
                {cam === "off" && <p>Turn on your camera and step back. When your shoulders and hips are visible, the piece appears on you automatically. Video stays on this device.</p>}
                {cam === "asking" && <p>Waiting for camera permission…</p>}
                {cam === "denied" && <p>Camera access was blocked. Allow camera access for this site in your browser settings, then try again.</p>}
                {cam === "unsupported" && <p>This browser can’t open the camera here. Use a recent Chrome or Safari over HTTPS, or upload a photo instead.</p>}
                {cam === "error" && <p>We couldn’t start a camera. Check that no other app is using it.</p>}
                {cam !== "asking" && (
                  <button type="button" className="btn btn-accent" onClick={() => startCamera()} disabled={arProducts.length === 0}>
                    Turn on camera
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
        {cam === "on" && (
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary" onClick={savePreview} disabled={tracking !== "tracking"}>
              <DownloadIcon /> Save this look
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                const next = facing === "user" ? "environment" : "user";
                setFacing(next);
                void startCamera(next);
              }}
            >
              Switch camera
            </button>
            <button type="button" className="btn btn-ghost" onClick={stop}>
              Turn off camera
            </button>
          </div>
        )}
        <p className="text-sm text-ink-soft">
          Live AR shows an illustrative cut-out of the piece fitted to your shoulders and hips in real time. It helps judge colour and proportion; it isn’t a photo-realistic render.
        </p>
      </div>

      <div className="grid min-w-0 content-start gap-6">
        {arProducts.length === 0 ? (
          <p className="rounded-md bg-chalk p-5">No pieces support live AR yet. Admins can add a transparent cut-out (“AR overlay image”) to a product.</p>
        ) : (
          <ProductPicker products={arProducts} value={productId} onChange={setProductId} />
        )}
        <section aria-labelledby="ai-snap" className="grid gap-3 rounded-md border border-ink/15 p-4">
          <h2 id="ai-snap" className="font-sans text-base font-semibold">
            Want a photo try-on too?
          </h2>
          {loggedIn ? (
            <>
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-4 accent-ink" />
                <span>Upload a single snapshot (never the live video) to create a try-on image. It’s private and auto-deleted.</span>
              </label>
              <button type="button" className="btn btn-ghost justify-self-start" disabled={cam !== "on" || !consent || !productId || pipeline.phase === "uploading" || pipeline.phase === "processing"} onClick={sendSnapshot}>
                Take snapshot for photo try-on
              </button>
              {providerIsDemo && <p className="text-sm text-ink-soft">Photo try-on is in demo mode until a provider is connected.</p>}
              <TryOnResult pipeline={pipeline} />
            </>
          ) : (
            <p className="text-sm">
              Live AR works without an account.{" "}
              <Link href="/login?next=/try-on/live" className="underline">
                Log in
              </Link>{" "}
              to save photo try-ons.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
