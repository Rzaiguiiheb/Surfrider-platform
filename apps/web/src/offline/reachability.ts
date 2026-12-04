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
  hostname?: string;
}

export function connectionProbePath(hostname: string): string {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
      host === '[::1]' || host === '::1' || host === '0.0.0.0') return '/health/internet';
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    const [a, b, c, d] = host.split('.').map(Number);
    if (a != null && b != null && c != null && d != null && [a, b, c, d].every(n => n <= 255) &&
        (a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168))) return '/health/internet';
  }
  return '/health/live';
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
    timeoutMs,
    hostname = typeof location === 'undefined' ? '' : location.hostname,
  }: ReachabilityOptions = {},
): ReachabilityMonitor {
  const probePath = connectionProbePath(hostname);
  const deadlineMs = timeoutMs ?? (probePath === '/health/internet' ? 7_500 : 3_000);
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
    }, deadlineMs);
    flight = { controller, timer };

    const complete = (reachable: boolean) => {
      if (disposed || flight?.controller !== controller) return;
      clearTimeout(timer);
      flight = null;
      publish(reachable && browserOnline() ? 'online' : 'offline');
    };

    void (async () => {
      try {
        const response = await fetcher(probePath, {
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

