import { importProductsCsv, type ImportResult } from "./importer";
import { logError } from "./audit";
import type { AppContext } from "./types";

const MAX_FEED_BYTES = 5 * 1024 * 1024;

interface FeedRow {
  id: number;
  name: string;
  retailer_id: number;
  url: string;
  mapping: string;
  defaults: string;
  max_rows: number;
}

const parse = (s: string) => {
  try {
    return JSON.parse(s) as Record<string, string>;
  } catch {
    return {};
  }
};

/** Download an authorised CSV feed and import it. */
export async function runFeed(ctx: AppContext, feedId: number, fetcher: typeof fetch = fetch): Promise<ImportResult> {
  const feed = await ctx.env.DB.prepare("SELECT id, name, retailer_id, url, mapping, defaults, max_rows FROM feed_sources WHERE id = ?").bind(feedId).first<FeedRow>();
  if (!feed) throw new Error("Feed not found");
  const nowIso = ctx.now().toISOString();
  let result: ImportResult;
  try {
    const res = await fetcher(feed.url, { headers: { accept: "text/csv,text/plain,*/*" } });
    if (!res.ok) throw new Error(`Feed returned HTTP ${res.status}`);
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_FEED_BYTES) throw new Error("Feed is larger than 5 MB — use a filtered feed URL");
    const text = await res.text();
    if (text.length > MAX_FEED_BYTES) throw new Error("Feed is larger than 5 MB — use a filtered feed URL");
    result = await importProductsCsv(ctx.env.DB, text, nowIso, {
      retailerId: feed.retailer_id,
      mapping: parse(feed.mapping),
      defaults: { data_source: "feed", image_license: "feed-authorized", ...parse(feed.defaults) },
      maxRows: feed.max_rows,
    });
  } catch (e) {
    await logError(ctx, "feed", e, `feed:${feed.id}`);
    result = { total: 0, ok: 0, failed: 0, errors: [{ row: 0, message: e instanceof Error ? e.message : String(e) }] };
  }
  const status = result.errors[0]?.row === 0 && result.total === 0 ? `error: ${result.errors[0]!.message}` : `ok ${result.ok}/${result.total}, failed ${result.failed}`;
  await ctx.env.DB.batch([
    ctx.env.DB.prepare("UPDATE feed_sources SET last_run_at = ?, last_status = ? WHERE id = ?").bind(nowIso, status.slice(0, 300), feed.id),
    ctx.env.DB.prepare("INSERT INTO import_runs (source, filename, rows_total, rows_ok, rows_failed, errors) VALUES ('feed', ?, ?, ?, ?, ?)").bind(
      feed.name.slice(0, 120),
      result.total,
      result.ok,
      result.failed,
      JSON.stringify(result.errors.slice(0, 200)),
    ),
  ]);
  return result;
}

/** Cron: run at most one due feed per invocation (keeps within free-plan subrequest limits). */
export async function runDueFeeds(ctx: AppContext, fetcher: typeof fetch = fetch): Promise<number | null> {
  const due = await ctx.env.DB.prepare(
    `SELECT id FROM feed_sources WHERE is_active = 1
       AND (last_run_at IS NULL OR datetime(last_run_at, '+' || every_hours || ' hours') <= datetime(?))
     ORDER BY last_run_at IS NOT NULL, last_run_at LIMIT 1`,
  )
    .bind(ctx.now().toISOString())
    .first<{ id: number }>();
  if (!due) return null;
  await runFeed(ctx, due.id, fetcher);
  return due.id;
}
