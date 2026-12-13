"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { api } from "@/lib/api-client";
import { FormStatus, TextField, Turnstile, formToObject } from "./fields";

export function AuthForm({ mode, turnstileSiteKey }: { mode: "login" | "register"; turnstileSiteKey?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [token, setToken] = useState<string>();
  const onToken = useCallback((t: string) => setToken(t), []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body: Record<string, unknown> = { ...formToObject(e.currentTarget), turnstileToken: token };
    if (mode === "register") body.acceptTerms = body.acceptTerms === "on";
    const res = await api(`/api/auth/${mode}`, { body });
    setBusy(false);
    if (!res.ok) {
      setError(res.error!.message);
      setFields(res.error!.fields ?? {});
      return;
    }
    const next = params.get("next");
    router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/account");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      <FormStatus error={error} />
      {mode === "register" && <TextField name="name" label="Your name" required autoComplete="name" error={fields.name} />}
      <TextField name="email" label="Email" type="email" required autoComplete="email" inputMode="email" error={fields.email} />
      <TextField
        name="password"
        label="Password"
        type="password"
        required
        autoComplete={mode === "login" ? "current-password" : "new-password"}
        hint={mode === "register" ? "At least 10 characters, with a letter and a number." : undefined}
        error={fields.password}
      />
      {mode === "register" && (
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="acceptTerms" className="mt-1 size-4 accent-ink" required />
          <span>
            I agree to the{" "}
            <Link href="/terms" className="underline">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="underline">
              Privacy Policy
            </Link>
            .{fields.acceptTerms && <span className="field-error block">{fields.acceptTerms}</span>}
          </span>
        </label>
      )}
      <Turnstile siteKey={turnstileSiteKey} onToken={onToken} />
      <button className="btn btn-primary" disabled={busy}>
        {busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
      </button>
    </form>
  );
}

export function ContactForm({ turnstileSiteKey }: { turnstileSiteKey?: string }) {
  const [state, setState] = useState<{ busy: boolean; error?: string; ok?: boolean; fields: Record<string, string> }>({ busy: false, fields: {} });
  const [token, setToken] = useState<string>();
  const onToken = useCallback((t: string) => setToken(t), []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setState({ busy: true, fields: {} });
    const res = await api("/api/contact", { body: { ...formToObject(form), turnstileToken: token } });
    if (res.ok) form.reset();
    setState({ busy: false, ok: res.ok, error: res.error?.message, fields: res.error?.fields ?? {} });
  }
  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      <FormStatus error={state.error} success={state.ok ? "Message sent. We reply within two working days." : null} />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField name="name" label="Name" required autoComplete="name" error={state.fields.name} />
        <TextField name="email" label="Email" type="email" required autoComplete="email" error={state.fields.email} />
      </div>
      <div className="field">
        <label htmlFor="f-topic" className="field-label">
          Topic
        </label>
        <select id="f-topic" name="topic" className="input" defaultValue="general">
          <option value="general">General question</option>
          <option value="brand-partnership">List my brand</option>
          <option value="privacy">Privacy or data request</option>
          <option value="bug">Something isn’t working</option>
          <option value="press">Press</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="f-message" className="field-label">
          Message <span className="text-madder">*</span>
        </label>
        <textarea id="f-message" name="message" rows={6} className="input" required aria-invalid={!!state.fields.message} />
        {state.fields.message && <p className="field-error">{state.fields.message}</p>}
      </div>
      <Turnstile siteKey={turnstileSiteKey} onToken={onToken} />
      <button className="btn btn-primary justify-self-start" disabled={state.busy}>
        {state.busy ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}

export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn-ghost"
      onClick={async () => {
        await api("/api/auth/logout", { method: "POST" });
        router.push("/");
        router.refresh();
      }}
    >
      Log out
    </button>
  );
}
