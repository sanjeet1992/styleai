import Link from "next/link";
import { overviewStats } from "@/server/handlers/admin";
import { affiliateReport } from "@/server/affiliate";
import { appContext } from "@/server/runtime";
import { providerStatus } from "@/server/page-data";
import { requirePageStaff } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function AdminOverview() {
  await requirePageStaff("/admin");
  const ctx = appContext();
  const [stats, report] = await Promise.all([overviewStats(ctx), affiliateReport(ctx, 30)]);
  const status = providerStatus();
  const max = Math.max(1, ...report.byDay.map((d) => d.clicks));
  const cards: [string, number, string][] = [
    ["Active products", stats.products, "/admin/products"],
    ["Brands", stats.brands, "/admin/brands"],
    ["Users", stats.users, "/admin/users"],
    ["Retailer clicks, 7 days", stats.clicks7d, "/admin"],
    ["Try-ons, 7 days", stats.jobs7d, "/admin/tryon_jobs"],
    ["Failed try-ons, 7 days", stats.failedJobs7d, "/admin/tryon_jobs"],
    ["Errors, 7 days", stats.errors7d, "/admin/errors"],
    ["New messages", stats.messages, "/admin/messages"],
  ];
  return (
    <div className="grid gap-10">
      <h1 className="text-5xl">Overview</h1>
      {(stats.demoProducts > 0 || status.isDemo) && (
        <div role="note" className="grid gap-1 rounded-md bg-haldi/30 p-4 text-sm">
          {stats.demoProducts > 0 && <p>{stats.demoProducts} demo products are live. Replace them with authorised feed data before launch (Import runs).</p>}
          {status.isDemo && <p>Virtual try-on is in demo mode. Set TRYON_PROVIDER=http with provider credentials to enable real results.</p>}
          {!status.turnstileSiteKey && <p>Turnstile is not configured. Add TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY before launch.</p>}
        </div>
      )}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md bg-ink/15 md:grid-cols-4">
        {cards.map(([label, n, href]) => (
          <Link key={label} href={href} className="bg-paper p-5 hover:bg-chalk">
            <dt className="text-sm text-ink-soft">{label}</dt>
            <dd className="mt-1 font-display text-4xl tabular-nums">{n.toLocaleString("en-IN")}</dd>
          </Link>
        ))}
      </dl>
      <section aria-labelledby="clicks" className="grid gap-4">
        <h2 id="clicks" className="text-3xl">
          Retailer clicks, last 30 days
        </h2>
        {report.byDay.length === 0 ? (
          <p className="text-ink-soft">No clicks yet. Clicks appear once products have active affiliate links.</p>
        ) : (
          <div className="flex h-40 items-end gap-1" role="img" aria-label={`Daily clicks, peak ${max}`}>
            {report.byDay.map((d) => (
              <div key={d.day} className="flex-1 rounded-t bg-ink" style={{ height: `${(d.clicks / max) * 100}%` }} title={`${d.day}: ${d.clicks}`} />
            ))}
          </div>
        )}
        <div className="grid gap-8 md:grid-cols-2">
          <Table title="By retailer" rows={report.byRetailer.map((r) => [r.retailer, r.clicks])} />
          <Table title="Top products" rows={report.byProduct.map((r) => [`${r.product} (${r.brand})`, r.clicks])} />
        </div>
      </section>
    </div>
  );
}

function Table({ title, rows }: { title: string; rows: [string, number][] }) {
  return (
    <div>
      <h3 className="mb-2 font-sans text-base font-semibold">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-soft">No data yet.</p>
      ) : (
        <table className="w-full text-sm">
          <tbody>
            {rows.map(([k, v]) => (
              <tr key={k} className="border-b border-ink/10">
                <td className="py-2">{k}</td>
                <td className="py-2 text-right tabular-nums">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
