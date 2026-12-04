import { syncPendingReports, type SyncOptions, type SyncRunResult } from "./sync.js";

export interface ForegroundSyncController {
  run: () => Promise<SyncRunResult>;
  stop: () => void;
}

/**
 * Runs only while the page is active. It never relies on Background Sync:
 * startup, reconnect, visible-tab and explicit manual calls are the triggers.
 */
export function startForegroundSync<TPayload extends Record<string, unknown>>(
  options: SyncOptions<TPayload>,
  subscribeSession?: (listener: () => void) => () => void,
): ForegroundSyncController {
  let stopped = false;
  let active: Promise<SyncRunResult> | undefined;
  let activeController: AbortController | undefined;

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

    activeController = new AbortController();
    const controller = activeController;
    active = syncPendingReports({ ...options, signal: controller.signal }).finally(() => {
      if (activeController === controller) {
        activeController = undefined;
        active = undefined;
      }
    });
    return active;
  };

  const onOnline = () => { void run(); };
  const onVisible = () => {
    if (document.visibilityState === "visible") void run();
  };
  const onSessionChanged = () => {
    const previous = active;
    activeController?.abort();
    if (previous) {
      void previous.finally(() => {
        if (!stopped) void run();
      });
    } else {
      void run();
    }
  };

  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisible);
  const unsubscribeSession = subscribeSession?.(onSessionChanged);

  void run();

  return {
    run,
    stop: () => {
      if (stopped) return;
      stopped = true;
      activeController?.abort();
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      unsubscribeSession?.();
    },
  };
}
