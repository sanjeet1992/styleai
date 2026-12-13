"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createBodyTracker } from "@/lib/ar/body-tracker";
import { CameraIcon } from "../icons";
import { ProductPicker, TryOnResult, useTryOnPipeline, type PickerProduct } from "./tryon-studio";

type CamState = "off" | "asking" | "on" | "denied" | "unsupported" | "error";

export function CameraTryOn({ products, loggedIn, providerIsDemo }: { products: PickerProduct[]; loggedIn: boolean; providerIsDemo: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackerRef = useRef(createBodyTracker());
  const [cam, setCam] = useState<CamState>("off");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [productId, setProductId] = useState<number | null>(products[0]?.id ?? null);
  const [showGuide, setShowGuide] = useState(true);
  const [consent, setConsent] = useState(false);
  const pipeline = useTryOnPipeline();
  const product = products.find((p) => p.id === productId);

  function stop() {
    trackerRef.current.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCam("off");
  }
  useEffect(() => stop, []);

  async function startCamera(mode = facing) {
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
      setCam("unsupported");
      return;
    }
    setCam("asking");
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 1706 } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCam("on");
      await trackerRef.current.start(videoRef.current!, () => {});
    } catch (e) {
      const name = (e as DOMException).name;
      setCam(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "error");
    }
  }

  async function capture() {
    const v = videoRef.current;
    if (!v || !productId) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const g = canvas.getContext("2d")!;
    if (facing === "user") {
      g.translate(canvas.width, 0);
      g.scale(-1, 1);
    }
    g.drawImage(v, 0, 0);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    if (blob) await pipeline.start(blob, productId);
  }

  if (!loggedIn) {
    return (
      <div className="rounded-md border border-ink/15 bg-chalk p-8">
        <p className="text-lg">Log in to use camera try-on.</p>
        <Link href="/login?next=/try-on/live" className="btn btn-primary mt-5">
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[1.1fr_minmax(0,1fr)]">
      <div className="grid content-start gap-4">
        <div className="relative aspect-[3/4] overflow-hidden rounded-md bg-ink">
          <video ref={videoRef} playsInline muted className={`size-full object-cover ${facing === "user" ? "-scale-x-100" : ""} ${cam === "on" ? "" : "invisible"}`} />
          {cam === "on" && showGuide && product?.image_src && (
            <>
              {/* Placement guide only — a translucent outline to frame your shot. Not a try-on. */}
              <img src={product.image_src} alt="" aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[22%] w-[55%] -translate-x-1/2 opacity-35 mix-blend-screen" />
              <span className="demo-tag absolute left-3 top-3 bg-chalk">Placement guide, not a try-on</span>
            </>
          )}
          {cam !== "on" && (
            <div className="absolute inset-0 grid place-items-center p-8 text-center text-chalk">
              <div className="grid justify-items-center gap-4">
                <CameraIcon className="size-10" />
                {cam === "off" && <p>Your camera stays off until you turn it on. Video is shown only on this device.</p>}
                {cam === "asking" && <p>Waiting for camera permission…</p>}
                {cam === "denied" && <p>Camera access was blocked. Allow camera access for this site in your browser settings, then try again.</p>}
                {cam === "unsupported" && <p>This browser can’t open the camera here. Use a recent Chrome or Safari over HTTPS, or upload a photo instead.</p>}
                {cam === "error" && <p>We couldn’t start a camera. Check that no other app is using it.</p>}
                {cam !== "asking" && (
                  <button type="button" className="btn btn-accent" onClick={() => startCamera()}>
                    Turn on camera
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
        {cam === "on" && (
          <div className="flex flex-wrap gap-3">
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
            <button type="button" className="btn btn-ghost" aria-pressed={showGuide} onClick={() => setShowGuide(!showGuide)}>
              {showGuide ? "Hide guide" : "Show guide"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={stop}>
              Turn off camera
            </button>
          </div>
        )}
      </div>
      <div className="grid min-w-0 content-start gap-6">
        <ProductPicker products={products} value={productId} onChange={setProductId} />
        <label className="flex items-start gap-3 rounded-md border border-ink/15 p-4 text-sm">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-4 accent-ink" />
          <span>When I take a snapshot, upload that single frame to create a try-on image. Live video is never uploaded.</span>
        </label>
        <button type="button" className="btn btn-primary justify-self-start" disabled={cam !== "on" || !consent || !productId || pipeline.phase === "uploading" || pipeline.phase === "processing"} onClick={capture}>
          Take snapshot and try on
        </button>
        {providerIsDemo && <p className="text-sm text-ink-soft">Demo mode: results are labelled placeholders until a try-on provider is connected.</p>}
        <TryOnResult pipeline={pipeline} />
      </div>
    </div>
  );
}
