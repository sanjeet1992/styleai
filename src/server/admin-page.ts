import { notFound, redirect } from "next/navigation";
import { getResource, type AdminResource } from "./admin-resources";
import { currentUser, db } from "./session";

export async function resourceForPage(key: string): Promise<AdminResource> {
  const r = getResource(key);
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/admin/${key}`)}`);
  if (!r || user.role === "user" || (r.minRole === "admin" && user.role !== "admin")) notFound();
  return r;
}

/** Options for ref fields (select boxes). Labels only — limited to 1,000 rows each. */
export async function refOptions(r: AdminResource): Promise<Record<string, { value: number; label: string }[]>> {
  const out: Record<string, { value: number; label: string }[]> = {};
  for (const f of r.fields) {
    if (f.type !== "ref" || !f.ref) continue;
    const rows = await db().prepare(`SELECT id, ${f.ref.label} AS label FROM ${f.ref.table} ORDER BY ${f.ref.label} LIMIT 1000`).all<{ id: number; label: string }>();
    out[f.name] = rows.results.map((x) => ({ value: x.id, label: x.label }));
  }
  return out;
}
