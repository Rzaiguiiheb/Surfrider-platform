export type ConnectivityState = "online" | "offline";

export interface ConnectivityMonitor {
  getSnapshot: () => ConnectivityState;
  subscribe: (listener: () => void) => () => void;
  dispose: () => void;
}

/**
 * Reports browser connectivity transitions. "Online" means a network interface
 * is available, not that the API is reachable; callers must still handle fetch
 * failures and should offer forecast refresh rather than silently forcing it.
 */
export type ConnectivityEventTarget = Pick<EventTarget, "addEventListener" | "removeEventListener">;

export function createConnectivityMonitor(
  onReconnect?: () => void,
  eventTarget: ConnectivityEventTarget = window,
  initiallyOnline = navigator.onLine,
): ConnectivityMonitor {
  let state: ConnectivityState = initiallyOnline ? "online" : "offline";
  const listeners = new Set<() => void>();

  const publish = (next: ConnectivityState) => {
    if (state === next) return;
    const wasOffline = state === "offline";
    state = next;
    for (const listener of listeners) listener();
    if (wasOffline && next === "online") onReconnect?.();
  };

  const onOnline = () => publish("online");
  const onOffline = () => publish("offline");
  eventTarget.addEventListener("online", onOnline);
  eventTarget.addEventListener("offline", onOffline);

  return {
    getSnapshot: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose: () => {
      eventTarget.removeEventListener("online", onOnline);
      eventTarget.removeEventListener("offline", onOffline);
      listeners.clear();
    },
  };
}
