"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api-client";
import { FormStatus, TextField } from "./fields";

type Status = { busy: boolean; error?: string; ok?: string; fields: Record<string, string> };
const idle: Status = { busy: false, fields: {} };

export function MeasurementsForm({ initial }: { initial: Record<string, unknown> | null }) {
  const [s, setS] = useState<Status>(idle);
  const v = (k: string) => (initial?.[k] as number | null | undefined) ?? "";
  const rows: [string, string, string][] = [
    ["height_cm", "Height", "Standing straight, without shoes."],
    ["chest_cm", "Chest / bust", "Around the fullest part, tape level under the arms."],
    ["waist_cm", "Waist", "Around your natural waistline."],
    ["hip_cm", "Hip", "Around the fullest part of your hips."],
    ["shoulder_cm", "Shoulder width", "Across the back, shoulder point to shoulder point."],
    ["inseam_cm", "Inseam", "Inside leg, crotch to ankle."],
    ["foot_length_cm", "Foot length", "Heel to longest toe, standing."],
  ];
  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setS({ busy: true, fields: {} });
        const body = Object.fromEntries(new FormData(e.currentTarget).entries());
        const res = await api("/api/account/measurements", { method: "PUT", body });
        setS({ busy: false, ok: res.ok ? "Measurements saved. Size suggestions now use them." : undefined, error: res.error?.message, fields: res.error?.fields ?? {} });
      }}
    >
      <FormStatus error={s.error} success={s.ok} />
      <div className="grid gap-5 sm:grid-cols-2">
        {rows.map(([name, label, hint]) => (
          <TextField key={name} name={name} label={`${label} (cm)`} type="number" step="0.5" inputMode="decimal" defaultValue={v(name)} hint={hint} error={s.fields[name]} />
        ))}
        <div className="field">
          <label htmlFor="f-fit_preference" className="field-label">
            How you like clothes to fit
          </label>
          <select id="f-fit_preference" name="fit_preference" className="input" defaultValue={(initial?.fit_preference as string) ?? "regular"}>
            <option value="slim">Snug</option>
            <option value="regular">Regular</option>
            <option value="relaxed">Roomy</option>
          </select>
        </div>
      </div>
      <button className="btn btn-primary justify-self-start" disabled={s.busy}>
        {s.busy ? "Saving…" : "Save measurements"}
      </button>
    </form>
  );
}

export interface AccountPrefs {
  gender_pref: string;
  favorite_brands: string[];
  favorite_colors: string[];
  styles: string[];
  budget_max_rupees: number | null;
  photo_retention_hours: number;
  personalization: boolean;
  marketing_emails: boolean;
}

export function ProfileForm({ profile, prefs, brands }: { profile: { display_name: string | null; city: string | null; country: string }; prefs: AccountPrefs | null; brands: { slug: string; name: string }[] }) {
  const [s, setS] = useState<Status>(idle);
  const styles = ["minimal", "classic", "street", "bohemian", "smart-casual", "traditional", "athleisure"];
  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setS({ busy: true, fields: {} });
        const body = {
          display_name: fd.get("display_name"),
          city: fd.get("city"),
          country: fd.get("country"),
          gender_pref: fd.get("gender_pref"),
          favorite_brands: fd.getAll("favorite_brands"),
          favorite_colors: String(fd.get("favorite_colors") ?? "").split(",").map((x) => x.trim()).filter(Boolean),
          styles: fd.getAll("styles"),
          budget_max_rupees: fd.get("budget_max_rupees"),
          photo_retention_hours: fd.get("photo_retention_hours"),
          personalization: fd.get("personalization") === "on",
          marketing_emails: fd.get("marketing_emails") === "on",
        };
        const res = await api("/api/account/profile", { method: "PUT", body });
        setS({ busy: false, ok: res.ok ? "Profile saved." : undefined, error: res.error?.message, fields: res.error?.fields ?? {} });
      }}
    >
      <FormStatus error={s.error} success={s.ok} />
      <div className="grid gap-5 sm:grid-cols-3">
        <TextField name="display_name" label="Display name" defaultValue={profile.display_name} error={s.fields.display_name} />
        <TextField name="city" label="City" defaultValue={profile.city} autoComplete="address-level2" />
        <TextField name="country" label="Country code" defaultValue={profile.country} hint="Two letters, e.g. IN" />
      </div>
      <fieldset>
        <legend className="field-label mb-2">I usually shop</legend>
        <div className="flex flex-wrap gap-2">
          {[["all", "Everything"], ["women", "Women"], ["men", "Men"], ["unisex", "Unisex"]].map(([v, l]) => (
            <label key={v} className="chip cursor-pointer">
              <input type="radio" name="gender_pref" value={v} defaultChecked={(prefs?.gender_pref ?? "all") === v} className="sr-only" />
              {l}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="field-label mb-2">Styles I like</legend>
        <div className="flex flex-wrap gap-2">
          {styles.map((st) => (
            <label key={st} className="chip cursor-pointer capitalize">
              <input type="checkbox" name="styles" value={st} defaultChecked={prefs?.styles.includes(st)} className="sr-only" />
              {st.replace("-", " ")}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="field-label mb-2">Favourite brands</legend>
        <div className="flex flex-wrap gap-2">
          {brands.map((b) => (
            <label key={b.slug} className="chip cursor-pointer">
              <input type="checkbox" name="favorite_brands" value={b.slug} defaultChecked={prefs?.favorite_brands.includes(b.slug)} className="sr-only" />
              {b.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField name="favorite_colors" label="Favourite colours" defaultValue={prefs?.favorite_colors.join(", ")} hint="Separate with commas, e.g. Black, Sage, Indigo" />
        <TextField name="budget_max_rupees" label="Usual budget per item (₹)" type="number" inputMode="numeric" defaultValue={prefs?.budget_max_rupees} error={s.fields.budget_max_rupees} />
      </div>
      <fieldset className="grid gap-3 rounded-md border border-ink/15 p-4">
        <legend className="field-label px-1">Privacy</legend>
        <div className="field">
          <label htmlFor="f-ret" className="field-label">
            Delete my try-on photos after
          </label>
          <select id="f-ret" name="photo_retention_hours" className="input sm:max-w-xs" defaultValue={String(prefs?.photo_retention_hours ?? 24)}>
            <option value="1">1 hour</option>
            <option value="24">24 hours</option>
            <option value="72">3 days</option>
            <option value="168">7 days</option>
          </select>
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="personalization" defaultChecked={prefs?.personalization ?? true} className="mt-1 size-4 accent-ink" />
          Use my preferences to personalise recommendations
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="marketing_emails" defaultChecked={prefs?.marketing_emails ?? false} className="mt-1 size-4 accent-ink" />
          Email me about new arrivals
        </label>
      </fieldset>
      <button className="btn btn-primary justify-self-start" disabled={s.busy}>
        {s.busy ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}

export function DangerZone({ storedPhotos }: { storedPhotos: number }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmText, setConfirmText] = useState("");
  return (
    <div className="grid gap-6">
      {msg && <FormStatus error={msg.ok ? null : msg.text} success={msg.ok ? msg.text : null} />}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-ink/15 p-5">
        <div>
          <p className="font-semibold">Delete my uploaded photos</p>
          <p className="text-sm text-ink-soft">{storedPhotos} photo{storedPhotos === 1 ? "" : "s"} stored. Removes every photo and try-on result now.</p>
        </div>
        <button
          type="button"
          className="btn btn-danger"
          onClick={async () => {
            const res = await api<{ removed: number }>("/api/account/photos", { method: "DELETE" });
            setMsg(res.ok ? { ok: true, text: `Deleted ${res.data!.removed} file(s).` } : { ok: false, text: res.error!.message });
            router.refresh();
          }}
        >
          Delete photos
        </button>
      </div>
      <div className="grid gap-3 rounded-md border border-madder/40 p-5">
        <p className="font-semibold text-madder">Delete my account</p>
        <p className="text-sm text-ink-soft">This permanently removes your profile, measurements, wishlist, outfits, photos and try-on history. It can’t be undone.</p>
        <label htmlFor="confirm-del" className="field-label">
          Type DELETE to confirm
        </label>
        <input id="confirm-del" className="input sm:max-w-xs" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />
        <button
          type="button"
          className="btn btn-danger justify-self-start"
          disabled={confirmText !== "DELETE"}
          onClick={async () => {
            const res = await api("/api/account", { method: "DELETE" });
            if (res.ok) {
              router.push("/?account=deleted");
              router.refresh();
            } else setMsg({ ok: false, text: res.error!.message });
          }}
        >
          Delete account permanently
        </button>
      </div>
    </div>
  );
}
