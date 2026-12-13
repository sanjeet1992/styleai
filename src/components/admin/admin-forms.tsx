"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api-client";
import type { AdminField } from "@/server/admin-resources";
import { FormStatus } from "../forms/fields";

export function AdminForm({ resourceKey, fields, refs, initial, recordId }: { resourceKey: string; fields: AdminField[]; refs: Record<string, { value: number; label: string }[]>; initial?: Record<string, unknown>; recordId?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ error?: string; ok?: string; fields: Record<string, string> }>({ fields: {} });

  const initialValue = (f: AdminField) => {
    const v = initial?.[f.name];
    if (v == null) return "";
    if (f.type === "money") return String(Number(v) / 100);
    return String(v);
  };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body: Record<string, unknown> = {};
    for (const f of fields) body[f.name] = f.type === "checkbox" ? fd.get(f.name) === "on" : (fd.get(f.name) ?? "");
    setBusy(true);
    const res = recordId ? await api(`/api/admin/${resourceKey}/${encodeURIComponent(recordId)}`, { method: "PATCH", body }) : await api(`/api/admin/${resourceKey}`, { body });
    setBusy(false);
    if (!res.ok) return setStatus({ error: res.error!.message, fields: res.error!.fields ?? {} });
    setStatus({ ok: recordId ? "Changes saved." : "Created.", fields: {} });
    if (!recordId) (e.target as HTMLFormElement).reset();
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      <FormStatus error={status.error} success={status.ok} />
      <div className="grid gap-5 md:grid-cols-2">
        {fields.map((f) => {
          const id = `adm-${f.name}`;
          const err = status.fields[f.name];
          const wide = f.type === "textarea" || f.type === "json";
          return (
            <div key={f.name} className={`field ${wide ? "md:col-span-2" : ""}`}>
              {f.type === "checkbox" ? (
                <label className="flex items-center gap-3 pt-6 text-sm font-semibold">
                  <input type="checkbox" name={f.name} defaultChecked={initial ? !!initial[f.name] : f.name === "is_active"} className="size-4 accent-ink" />
                  {f.label}
                </label>
              ) : (
                <>
                  <label htmlFor={id} className="field-label">
                    {f.label}
                    {f.required && <span className="text-madder"> *</span>}
                  </label>
                  {f.type === "select" || f.type === "ref" ? (
                    <select id={id} name={f.name} className="input" defaultValue={initialValue(f)} aria-invalid={!!err}>
                      <option value="">{f.required ? "Choose…" : "None"}</option>
                      {(f.type === "select" ? (f.options ?? []).map((o) => ({ value: o, label: o })) : (refs[f.name] ?? [])).map((o) => (
                        <option key={String(o.value)} value={String(o.value)}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : wide ? (
                    <textarea id={id} name={f.name} rows={f.type === "json" ? 8 : 4} className={`input ${f.type === "json" ? "font-mono text-xs" : ""}`} defaultValue={initialValue(f)} aria-invalid={!!err} />
                  ) : (
                    <input id={id} name={f.name} type={f.type === "number" || f.type === "money" ? "number" : f.type === "url" ? "url" : "text"} step={f.type === "money" ? "0.01" : undefined} className="input" defaultValue={initialValue(f)} aria-invalid={!!err} />
                  )}
                  {f.help && !err && <p className="field-hint">{f.help}</p>}
                  {err && <p className="field-error">{err}</p>}
                </>
              )}
            </div>
          );
        })}
      </div>
      <button className="btn btn-primary justify-self-start" disabled={busy}>
        {busy ? "Saving…" : recordId ? "Save changes" : "Create"}
      </button>
    </form>
  );
}

export function DeleteRecord({ resourceKey, recordId }: { resourceKey: string; recordId: string }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  return (
    <div className="grid gap-2 border-t border-ink/15 pt-6">
      {err && <FormStatus error={err} />}
      {armed ? (
        <div className="flex gap-3">
          <button
            type="button"
            className="btn btn-danger"
            onClick={async () => {
              const res = await api(`/api/admin/${resourceKey}/${encodeURIComponent(recordId)}`, { method: "DELETE" });
              if (res.ok) router.push(`/admin/${resourceKey}`);
              else setErr(res.error!.message);
            }}
          >
            Yes, delete permanently
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setArmed(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button type="button" className="btn btn-danger justify-self-start" onClick={() => setArmed(true)}>
          Delete
        </button>
      )}
    </div>
  );
}

export function RoleForm({ userId, current }: { userId: string; current: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="grid gap-3 border-t border-ink/15 pt-6"
      onSubmit={async (e) => {
        e.preventDefault();
        const role = new FormData(e.currentTarget).get("role");
        const res = await api(`/api/admin/users/${userId}/role`, { body: { role } });
        setMsg(res.ok ? { ok: true, text: "Role updated." } : { ok: false, text: res.error!.message });
        router.refresh();
      }}
    >
      <h2 className="text-2xl">Staff role</h2>
      {msg && <FormStatus error={msg.ok ? null : msg.text} success={msg.ok ? msg.text : null} />}
      <label htmlFor="role" className="field-label">
        Role
      </label>
      <select id="role" name="role" defaultValue={current} className="input max-w-xs">
        <option value="none">Customer (no admin access)</option>
        <option value="editor">Editor (catalogue and content)</option>
        <option value="admin">Admin (everything)</option>
      </select>
      <button className="btn btn-primary justify-self-start">Update role</button>
    </form>
  );
}

export function ImportForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ total: number; ok: number; failed: number; errors: { row: number; message: string }[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="grid gap-4 rounded-md border border-ink/15 bg-chalk p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const res = await api<typeof result>("/api/admin/import", { form: new FormData(e.currentTarget) });
        setBusy(false);
        if (res.ok) {
          setResult(res.data!);
          router.refresh();
        } else setError(res.error!.message);
      }}
    >
      <h2 className="text-2xl">Import products from CSV</h2>
      <p className="text-sm text-ink-soft">
        Columns: slug, name, brand_slug, category_slug, gender, price_inr, original_price_inr, availability, description, material, fit_type, style_tags, occasion_tags, colors (use |), sizes (use |), image_src, image_license, retailer_slug, affiliate_url, data_source. Existing slugs are updated. Max 2,000 rows.
      </p>
      <input type="file" name="file" accept=".csv,text/csv" required className="text-sm" />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="authorized" required className="mt-1 size-4 accent-ink" />
        This data comes from an official API, an authorised affiliate feed, a licensed source or the brand itself, and images are ours or licensed.
      </label>
      <button className="btn btn-primary justify-self-start" disabled={busy}>
        {busy ? "Importing…" : "Import"}
      </button>
      {error && <FormStatus error={error} />}
      {result && (
        <div role="status" className="text-sm">
          <p>
            {result.ok} of {result.total} rows imported, {result.failed} failed.
          </p>
          {result.errors.length > 0 && (
            <ul className="mt-2 grid max-h-48 gap-1 overflow-y-auto text-madder">
              {result.errors.map((er) => (
                <li key={`${er.row}-${er.message}`}>
                  Row {er.row}: {er.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}

export function RunFeedButton({ feedId }: { feedId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string; errors?: { row: number; message: string }[] } | null>(null);
  return (
    <div className="grid gap-3 border-t border-ink/15 pt-6">
      <h2 className="text-2xl">Import now</h2>
      <p className="text-sm text-ink-soft">Downloads the feed and imports up to “Max rows”. Existing products with the same slug are updated.</p>
      <button
        type="button"
        className="btn btn-primary justify-self-start"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const res = await api<{ total: number; ok: number; failed: number; errors: { row: number; message: string }[] }>(`/api/admin/feeds/${feedId}/run`, { method: "POST" });
          setBusy(false);
          setResult(res.ok ? { ok: true, text: `${res.data!.ok} of ${res.data!.total} rows imported, ${res.data!.failed} failed.`, errors: res.data!.errors } : { ok: false, text: res.error!.message });
          router.refresh();
        }}
      >
        {busy ? "Importing…" : "Run now"}
      </button>
      {result && <FormStatus error={result.ok ? null : result.text} success={result.ok ? result.text : null} />}
      {result?.errors && result.errors.length > 0 && (
        <ul className="grid max-h-48 gap-1 overflow-y-auto text-sm text-madder">
          {result.errors.slice(0, 50).map((e) => (
            <li key={`${e.row}-${e.message}`}>{e.row ? `Row ${e.row}: ` : ""}{e.message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
