import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";

describe("health endpoints", () => {
  it("reports liveness without requiring database connectivity", async () => {
    const app = createApp({
      checkDatabase: vi.fn().mockRejectedValue(new Error("database down")),
    });

    const response = await request(app).get("/health/live");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("reports readiness when the database check succeeds", async () => {
    const app = createApp({ checkDatabase: vi.fn().mockResolvedValue(undefined) });

    const response = await request(app).get("/health/ready");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ready",
      dependencies: { database: "ok" },
    });
  });

  it("returns 503 when the database is unavailable", async () => {
    const app = createApp({
      checkDatabase: vi.fn().mockRejectedValue(new Error("database down")),
    });

    const response = await request(app).get("/health/ready");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: "not_ready",
      dependencies: { database: "unavailable" },
    });
  });

  it("returns 503 when the database readiness check times out", async () => {
    const app = createApp({
      checkDatabase: () => new Promise<void>(() => undefined),
      healthCheckTimeoutMs: 100,
    });

    const response = await request(app).get("/health/ready");

    expect(response.status).toBe(503);
  });
});
