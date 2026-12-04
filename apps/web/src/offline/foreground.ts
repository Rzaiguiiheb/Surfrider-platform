import {
  listLocalReports,
  listOutbox,
  offlineDatabase,
} from "./database.js";
import { syncPendingReports, type SyncOptions, type SyncRunResult } from "./sync.js";

export interface ForegroundSyncController {
  run: () => Promise<SyncRunResult>;
  stop: () => void;
}

/**
 * Runs only while the page is active. It never relies on Background Sync:
 * startup, reconnect, visible-tab, session changes and due retry times trigger it.
 */
export function startForegroundSync<TPayload extends Record<string, unknown>>(
  options: SyncOptions<TPayload>,
  subscribeSession?: (listener: () => void) => () => void,
): ForegroundSyncController {
  let stopped = false;
  let active: Promise<SyncRunResult> | undefined;
  let activeController: AbortController | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  const database = options.database ?? offlineDatabase;

  const clearRetryTimer = () => {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = undefined;
  };

  const scheduleNextRetry = async () => {
    if (stopped) return;
    const session = await options.getSession().catch(() => null);
    if (stopped || !session?.accountId || !session.accessToken) return;

    const [queued, reports] = await Promise.all([
      listOutbox<Record<string, unknown>>(session.accountId, database),
      listLocalReports(session.accountId, database),
    ]);
    const retryTimes = [
      ...queued.map((item) => item.retryAfter ? Date.parse(item.retryAfter) : Number.NaN),
      ...reports
        .filter((report) => report.syncStatus === "syncing" && report.syncStartedAt)
        .map((report) => Date.parse(report.syncStartedAt!) + 2 * 60_000),
    ].filter((time) => Number.isFinite(time));
    if (retryTimes.length === 0 || stopped) return;

    const nextRetryAt = Math.min(...retryTimes);
    const delay = Math.max(0, Math.min(nextRetryAt - Date.now(), 15 * 60_000));
    clearRetryTimer();
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      void run().catch(()=>undefined);
    }, delay);
  };

  const run = (): Promise<SyncRunResult> => {
    if (stopped) {
      return Promise.resolve({
        status: "aborted",
        attempted: 0,
        synced: 0,
        retried: 0,
        failed: 0,
      });
    }
    if (active) return active;
    clearRetryTimer();

    activeController = new AbortController();
    const controller = activeController;
    active = syncPendingReports({ ...options, signal: controller.signal }).finally(() => {
      if (activeController === controller) {
        activeController = undefined;
        active = undefined;
        void scheduleNextRetry().catch(()=>undefined);
      }
    });
    return active;
  };

  const onOnline = () => { void run().catch(()=>undefined); };
  const onVisible = () => {
    if (document.visibilityState === "visible") void run().catch(()=>undefined);
  };
  const onSessionChanged = () => {
    const previous = active;
    clearRetryTimer();
    activeController?.abort();
    if (previous) {
      void previous.catch(()=>undefined).finally(() => {
        if (!stopped) void run().catch(()=>undefined);
      });
    } else {
      void run().catch(()=>undefined);
    }
  };

  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisible);
  const unsubscribeSession = subscribeSession?.(onSessionChanged);

  void run().catch(()=>undefined);

  return {
    run,
    stop: () => {
      if (stopped) return;
      stopped = true;
      clearRetryTimer();
      activeController?.abort();
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      unsubscribeSession?.();
    },
  };
}
