"use client";

import { useEffect, useRef } from "react";

export function TextField({
  name,
  label,
  type = "text",
  error,
  hint,
  defaultValue,
  required,
  autoComplete,
  inputMode,
  min,
  max,
  step,
  placeholder,
}: {
  name: string;
  label: string;
  type?: string;
  error?: string;
  hint?: string;
  defaultValue?: string | number | null;
  required?: boolean;
  autoComplete?: string;
  inputMode?: "numeric" | "decimal" | "email" | "text";
  min?: number;
  max?: number;
  step?: number | string;
  placeholder?: string;
}) {
  const id = `f-${name}`;
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
        {required && <span className="text-madder"> *</span>}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        className="input"
        defaultValue={defaultValue ?? undefined}
        required={required}
        autoComplete={autoComplete}
        inputMode={inputMode}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

export function FormStatus({ error, success }: { error?: string | null; success?: string | null }) {
  if (error)
    return (
      <p role="alert" className="rounded-md border border-madder/40 bg-madder/5 p-3 text-sm text-madder">
        {error}
      </p>
    );
  if (success)
    return (
      <p role="status" className="rounded-md border border-leaf/40 bg-leaf/5 p-3 text-sm text-leaf">
        {success}
      </p>
    );
  return null;
}

/** Cloudflare Turnstile widget. Renders nothing when no site key is configured (local dev). */
export function Turnstile({ siteKey, onToken }: { siteKey?: string; onToken: (t: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!siteKey || !ref.current) return;
    const w = window as unknown as { turnstile?: { render: (el: HTMLElement, o: object) => void } };
    const render = () => w.turnstile?.render(ref.current!, { sitekey: siteKey, callback: onToken });
    if (w.turnstile) return render();
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = render;
    document.head.appendChild(s);
  }, [siteKey, onToken]);
  if (!siteKey) return null;
  return <div ref={ref} className="min-h-[65px]" />;
}

export function formToObject(form: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(Array.from(new FormData(form).entries()).filter(([, v]) => typeof v === "string") as [string, string][]);
}
