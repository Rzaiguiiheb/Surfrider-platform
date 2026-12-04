import { Router } from "express";

export type HealthDependencies = {
  checkDatabase: () => Promise<void>;
  timeoutMs: number;
};

export function createHealthRouter(dependencies: HealthDependencies): Router {
  const router = Router();

  router.get("/live", (_req, res) => {
    res.set("Cache-Control", "no-store").status(200).json({ status: "ok" });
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
