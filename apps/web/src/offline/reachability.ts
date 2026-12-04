export type ReachabilityState = 'checking' | 'online' | 'offline';

export interface ReachabilityMonitor {
  getState: () => ReachabilityState;
  refresh: () => void;
  dispose: () => void;
}

interface ReachabilityOptions {
  eventTarget?: EventTarget;
  visibilityTarget?: EventTarget;
  browserOnline?: () => boolean;
  visible?: () => boolean;
  fetcher?: typeof fetch;
  intervalMs?: number;
  timeoutMs?: number;
}

/** An active tab checks the live app, rather than trusting the network-interface flag. */
export function monitorReachability(
  onChange: (next: ReachabilityState, previous: ReachabilityState) => void,
  {
    eventTarget = window,
    visibilityTarget = document,
    browserOnline = () => navigator.onLine,
    visible = () => document.visibilityState === 'visible',
    fetcher = fetch,
    intervalMs = 8_000,
    timeoutMs = 3_000,
  }: ReachabilityOptions = {},
): ReachabilityMonitor {
  let state: ReachabilityState = browserOnline() ? 'checking' : 'offline';
  let disposed = false;
  let flight: { controller: AbortController; timer: ReturnType<typeof setTimeout> } | null = null;

  const publish = (next: ReachabilityState) => {
    if (disposed || next === state) return;
    const previous = state;
    state = next;
    onChange(next, previous);
  };

  const cancel = () => {
    const previous = flight;
    flight = null;
    if (!previous) return;
    clearTimeout(previous.timer);
    previous.controller.abort();
  };

  const offline = () => {
    cancel();
    publish('offline');
  };

  const refresh = () => {
    if (disposed) return;
    if (!browserOnline()) { offline(); return; }
    if (flight) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      if (flight?.controller === controller) offline();
    }, timeoutMs);
    flight = { controller, timer };

    const complete = (reachable: boolean) => {
      if (disposed || flight?.controller !== controller) return;
      clearTimeout(timer);
      flight = null;
      publish(reachable && browserOnline() ? 'online' : 'offline');
    };

    void (async () => {
      try {
        const response = await fetcher('/health/live', {
          cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal,
        });
        const body: unknown = response.ok ? await response.json() : null;
        complete(typeof body === 'object' && body !== null && 'status' in body && body.status === 'ok');
      } catch { complete(false); }
    })();
  };

  const checkWhenVisible = () => { if (visible()) refresh(); };
  eventTarget.addEventListener('online', refresh);
  eventTarget.addEventListener('offline', offline);
  eventTarget.addEventListener('focus', checkWhenVisible);
  visibilityTarget.addEventListener('visibilitychange', checkWhenVisible);
  const interval = setInterval(checkWhenVisible, intervalMs);
  checkWhenVisible();

  return {
    getState: () => state,
    refresh,
    dispose: () => {
      disposed = true;
      clearInterval(interval);
      cancel();
      eventTarget.removeEventListener('online', refresh);
      eventTarget.removeEventListener('offline', offline);
      eventTarget.removeEventListener('focus', checkWhenVisible);
      visibilityTarget.removeEventListener('visibilitychange', checkWhenVisible);
    },
  };
}

