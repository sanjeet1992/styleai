"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api-client";
import { HeartIcon } from "../icons";

export function WishlistButton({ productId, initialSaved, loggedIn }: { productId: number; initialSaved: boolean; loggedIn: boolean }) {
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();

  async function toggle() {
    if (!loggedIn) {
      router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    setBusy(true);
    setErr(null);
    const res = saved ? await api(`/api/wishlist/${productId}`, { method: "DELETE" }) : await api("/api/wishlist", { body: { productId } });
    setBusy(false);
    if (res.ok) setSaved(!saved);
    else setErr(res.error!.message);
  }

  return (
    <>
      <button type="button" onClick={toggle} disabled={busy} aria-pressed={saved} className="btn btn-ghost" aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}>
        <HeartIcon fill={saved ? "currentColor" : "none"} />
        {saved ? "Saved" : "Save"}
      </button>
      {err && (
        <p role="alert" className="field-error w-full">
          {err}
        </p>
      )}
    </>
  );
}
