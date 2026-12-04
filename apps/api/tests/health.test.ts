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

  it("shares a short internet probe without mixing it with liveness or database checks", async () => {
    const checkDatabase = vi.fn().mockRejectedValue(new Error("database down"));
    const fetchInternet = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));
    const app = createApp({ checkDatabase, fetchInternet });
    expect((await request(app).get("/health/live")).status).toBe(200);
    expect(fetchInternet).not.toHaveBeenCalled();
    const probes = await Promise.all([request(app).get("/health/internet"), request(app).get("/health/internet")]);
    for (const probe of probes) {
      expect(probe.status).toBe(200);
      expect(probe.headers["cache-control"]).toBe("no-store");
      expect(probe.body).toEqual({ status: "ok" });
    }
    expect(fetchInternet).toHaveBeenCalledTimes(1);
    expect(fetchInternet).toHaveBeenCalledWith("https://open-meteo.com/robots.txt", expect.objectContaining({ method: "HEAD", redirect: "error" }));
    expect(checkDatabase).not.toHaveBeenCalled();
  });

  it("distinguishes failed internet access from a working localhost server", async () => {
    const app = createApp({ fetchInternet: vi.fn<typeof fetch>().mockRejectedValue(new Error("network down")) });
    const response = await request(app).get("/health/internet");
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: "unreachable" });
    expect((await request(app).get("/health/live")).status).toBe(200);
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
