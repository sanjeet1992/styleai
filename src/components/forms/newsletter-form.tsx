"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";

export function NewsletterForm() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mt-6"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        setBusy(true);
        const res = await api("/api/newsletter", { body: { email: new FormData(form).get("email") } });
        setBusy(false);
        setMsg(res.ok ? { ok: true, text: "You’re subscribed. Unsubscribe from any email." } : { ok: false, text: res.error?.fields?.email ?? res.error!.message });
        if (res.ok) form.reset();
      }}
    >
      <label htmlFor="nl-email" className="text-sm text-chalk/80">
        Email address
      </label>
      <div className="mt-2 flex gap-2">
        <input id="nl-email" name="email" type="email" required autoComplete="email" className="input min-w-0 flex-1 border-white/20 bg-white/10 text-chalk placeholder:text-chalk/50" placeholder="you@example.com" />
        <button className="btn btn-accent" disabled={busy}>
          Subscribe
        </button>
      </div>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-haldi" : "text-[#ff9aa9]"}`}>
          {msg.text}
        </p>
      )}
    </form>
  );
}
