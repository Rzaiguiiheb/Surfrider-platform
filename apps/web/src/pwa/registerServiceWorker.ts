/**
 * Register the app-shell service worker only in production. The worker caches
 * navigation fallback and versioned static assets, never API/auth/admin data.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;

  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
      // Offline reporting remains available in the current tab if registration fails.
    });
  }, { once: true });
}
