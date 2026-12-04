import { Router } from "express";

export type HealthDependencies = {
  checkDatabase: () => Promise<void>;
  timeoutMs: number;
  fetchInternet?: typeof fetch;
};

const INTERNET_PROBE_URL = "https://open-meteo.com/robots.txt";
const INTERNET_PROBE_TTL_MS = 3_000;
const INTERNET_PROBE_TIMEOUT_MS = 6_500;

function internetProbe(fetcher: typeof fetch) {
  let previous: { reachable: boolean; expires: number } | undefined;
  let pending: Promise<boolean> | undefined;
  return () => {
    if (previous && previous.expires > Date.now()) return Promise.resolve(previous.reachable);
    if (pending) return pending;
    pending = Promise.resolve().then(() => fetcher(INTERNET_PROBE_URL, {
      method: "HEAD",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(INTERNET_PROBE_TIMEOUT_MS),
    })).then(response => response.ok, () => false).then(reachable => {
      previous = { reachable, expires: Date.now() + INTERNET_PROBE_TTL_MS };
      return reachable;
    }).finally(() => { pending = undefined; });
    return pending;
  };
}

export function createHealthRouter(dependencies: HealthDependencies): Router {
  const router = Router();
  const checkInternet = internetProbe(dependencies.fetchInternet ?? fetch);

  router.get("/live", (_req, res) => {
    res.set("Cache-Control", "no-store").status(200).json({ status: "ok" });
  });

  // Local/LAN builds may reach this server even after the internet link drops.
  // This check is independent of database readiness and normal app liveness.
  router.get("/internet", async (_req, res) => {
    const reachable = await checkInternet();
    res.set("Cache-Control", "no-store")
      .status(reachable ? 200 : 503)
      .json({ status: reachable ? "ok" : "unreachable" });
  });

  router.get("/ready", async (_req, res) => {
    let timeout: NodeJS.Timeout | undefined;

    try {
      await Promise.race([
        dependencies.checkDatabase(),
        new Promise<never>((_resolve, reject) => {
          timeout = setTimeout(
            () => reject(new Error("Database readiness check timed out")),
            dependencies.timeoutMs,
          );
          timeout.unref();
        }),
      ]);

      res.status(200).json({ status: "ready", dependencies: { database: "ok" } });
    } catch {
      res.status(503).json({
        status: "not_ready",
        dependencies: { database: "unavailable" },
      });
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  });

  return router;
}
