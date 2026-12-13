"use client";

import { useState } from "react";

/** WhatsApp-first sharing (India), native share sheet where available, copy-link fallback. */
export function ShareButtons({ title, path }: { title: string; path: string }) {
  const [copied, setCopied] = useState(false);
  const url = () => `${window.location.origin}${path}`;
  const text = (u: string) => `${title} — try it on with StyleAI: ${u}`;
  return (
    <div className="flex flex-wrap gap-2">
      <a
        className="btn btn-ghost min-h-10"
        href={`https://wa.me/?text=${encodeURIComponent(text(`https://minalstyleai.neetpaths.com${path}`))}`}
        onClick={(e) => {
          e.currentTarget.href = `https://wa.me/?text=${encodeURIComponent(text(url()))}`;
        }}
        target="_blank"
        rel="noopener"
      >
        Share on WhatsApp
      </a>
      <button
        type="button"
        className="btn btn-ghost min-h-10"
        onClick={async () => {
          const u = url();
          if (navigator.share) {
            await navigator.share({ title, text: text(u), url: u }).catch(() => {});
          } else {
            await navigator.clipboard.writeText(u);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }
        }}
      >
        {copied ? "Link copied" : "Share"}
      </button>
    </div>
  );
}
