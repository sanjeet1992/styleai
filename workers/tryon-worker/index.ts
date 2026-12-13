/**
 * StyleAI background Worker
 *  - Queue consumer for virtual try-on jobs (styleai-tryon)
 *  - Hourly cron: deletes expired private photos/results + expired sessions (retention policy)
 * Shares business logic with the web app via src/server.
 */
import { processTryOnJob, purgeExpiredMedia } from "../../src/server/tryon";
import { runDueFeeds } from "../../src/server/feeds";
import { logError } from "../../src/server/audit";
import type { AppContext, AppEnv, TryOnQueueMessage } from "../../src/server/types";

interface QueueMessage<T> {
  body: T;
  ack(): void;
  retry(opts?: { delaySeconds?: number }): void;
}
interface MessageBatch<T> {
  messages: readonly QueueMessage<T>[];
}
interface ExecCtx {
  waitUntil(p: Promise<unknown>): void;
}

const ctxFor = (env: AppEnv, exec: ExecCtx): AppContext => ({ env, now: () => new Date(), waitUntil: (p) => exec.waitUntil(p) });

export default {
  async queue(batch: MessageBatch<TryOnQueueMessage>, env: AppEnv, exec: ExecCtx): Promise<void> {
    const ctx = ctxFor(env, exec);
    for (const msg of batch.messages) {
      try {
        await processTryOnJob(ctx, msg.body.jobId);
        msg.ack();
      } catch (e) {
        await logError(ctx, "tryon-queue", e, msg.body.jobId);
        msg.retry({ delaySeconds: 30 });
      }
    }
  },

  async scheduled(_event: unknown, env: AppEnv, exec: ExecCtx): Promise<void> {
    const ctx = ctxFor(env, exec);
    try {
      const removed = await purgeExpiredMedia(ctx);
      console.log(`[retention] removed ${removed} expired private objects`);
      const feed = await runDueFeeds(ctx);
      if (feed) console.log(`[feeds] imported feed ${feed}`);
    } catch (e) {
      await logError(ctx, "retention-cron", e);
    }
  },
};
