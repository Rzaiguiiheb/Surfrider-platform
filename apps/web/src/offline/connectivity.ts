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
export function createConnectivityMonitor(
  onReconnect?: () => void,
): ConnectivityMonitor {
  let state: ConnectivityState = navigator.onLine ? "online" : "offline";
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
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);

  return {
    getSnapshot: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose: () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      listeners.clear();
    },
  };
}
