import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { loadEnvironment } from "./config/env.js";
import { prisma } from "./lib/prisma.js";

async function main() {
  const env = loadEnvironment();

  await prisma.$connect();

  const server = createServer(
    createApp({ healthCheckTimeoutMs: env.HEALTH_CHECK_TIMEOUT_MS, ...(env.NODE_ENV === 'production' ? { webDistPath: fileURLToPath(new URL('../../web/dist/', import.meta.url)) } : {}) }),
  );

  server.listen(env.PORT, () => {
    console.info(JSON.stringify({
      level: "info",
      message: "Ocean Pulse API listening",
      port: env.PORT,
      environment: env.NODE_ENV,
    }));
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;

    console.info(JSON.stringify({ level: "info", message: "Shutdown requested", signal }));

    server.close(async (error) => {
      try {
        await prisma.$disconnect();
      } finally {
        process.exit(error ? 1 : 0);
      }
    });

    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

main().catch(async (error: unknown) => {
  console.error(JSON.stringify({
    level: "fatal",
    message: error instanceof Error ? error.message : "Unknown startup error",
  }));
  await prisma.$disconnect();
  process.exit(1);
});
