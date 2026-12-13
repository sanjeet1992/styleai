import Link from "next/link";
import { adminList } from "@/server/handlers/admin";
import { appContext } from "@/server/runtime";
import { refOptions, resourceForPage } from "@/server/admin-page";
import { AdminForm, ImportForm } from "@/components/admin/admin-forms";
import { formatPaise } from "@/lib/format";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ section: string }>; searchParams: Promise<{ q?: string; page?: string }> };

export default async function AdminSection({ params, searchParams }: Props) {
  const { section } = await params;
  const sp = await searchParams;
  const r = await resourceForPage(section);
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await adminList(appContext(), r, { q: sp.q?.slice(0, 80), page });
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const canCreate = !r.readOnly && !["users", "messages"].includes(r.key);
  const refs = canCreate ? await refOptions(r) : {};
  const fmt = (col: string, v: unknown) => {
    if (v == null) return "—";
    if (col.endsWith("_paise")) return formatPaise(Number(v));
    if (col.startsWith("is_")) return v ? "Yes" : "No";
    const s = String(v);
    return s.length > 60 ? `${s.slice(0, 57)}…` : s;
  };
  return (
    <div className="grid gap-8">
      <div>
        <h1 className="text-5xl">{r.label}</h1>
        {r.description && <p className="mt-2 max-w-2xl text-ink-soft">{r.description}</p>}
      </div>

      {r.key === "imports" && <ImportForm />}

      {r.searchColumns && (
        <form method="get" className="flex max-w-md gap-2" role="search">
          <label htmlFor="adm-q" className="sr-only">
            Search {r.label}
          </label>
          <input id="adm-q" name="q" defaultValue={sp.q ?? ""} className="input" placeholder={`Search ${r.label.toLowerCase()}`} />
          <button className="btn btn-primary">Search</button>
        </form>
      )}

      <div className="overflow-x-auto rounded-md border border-ink/15">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="bg-chalk">
            <tr>
              {r.listColumns.map((c) => (
                <th key={c} scope="col" className="whitespace-nowrap px-3 py-2 font-semibold">
                  {c.replace(/_/g, " ")}
                </th>
              ))}
              {!r.readOnly && <th className="px-3 py-2" />}
            </tr>
          </thead>
          <tbody>
            {data.rows.length === 0 && (
              <tr>
                <td colSpan={r.listColumns.length + 1} className="px-3 py-8 text-center text-ink-soft">
                  Nothing here yet.
                </td>
              </tr>
            )}
            {data.rows.map((row) => {
              const id = String((row as Record<string, unknown>)[r.pk]);
              return (
                <tr key={id} className="border-t border-ink/10">
                  {r.listColumns.map((c) => (
                    <td key={c} className="whitespace-nowrap px-3 py-2">
                      {fmt(c, (row as Record<string, unknown>)[c])}
                    </td>
                  ))}
                  {!r.readOnly && (
                    <td className="px-3 py-2 text-right">
                      <Link href={`/admin/${r.key}/${encodeURIComponent(id)}`} className="underline">
                        Edit
                      </Link>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav aria-label="Pagination" className="flex gap-3 text-sm">
          {page > 1 && <Link className="underline" href={`?page=${page - 1}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`}>Previous</Link>}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages && <Link className="underline" href={`?page=${page + 1}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`}>Next</Link>}
        </nav>
      )}

      {canCreate && (
        <section aria-labelledby="new" className="grid gap-4 border-t border-ink/15 pt-8">
          <h2 id="new" className="text-3xl">
            Add {r.label.toLowerCase().replace(/s$/, "")}
          </h2>
          <AdminForm resourceKey={r.key} fields={r.fields} refs={refs} />
        </section>
      )}
    </div>
  );
}
