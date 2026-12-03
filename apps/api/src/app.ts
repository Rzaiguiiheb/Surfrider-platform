import express from "express";
import { errorHandler } from "./middleware/error.js";
import { prisma } from "./lib/prisma.js";
import { createHealthRouter } from "./routes/health.js";

export type AppDependencies = {
  checkDatabase?: () => Promise<void>;
  healthCheckTimeoutMs?: number;
};

export function createApp(dependencies: AppDependencies = {}) {
  const app = express();
  const checkDatabase =
    dependencies.checkDatabase ??
    (async () => {
      await prisma.$queryRaw`SELECT 1`;
    });

  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));
  app.use(
    "/health",
    createHealthRouter({
      checkDatabase,
      timeoutMs: dependencies.healthCheckTimeoutMs ?? 2_000,
    }),
  );
  app.use(errorHandler);

  return app;
}
