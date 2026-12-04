import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  listLocalReports,
  listOutbox,
  markReportFailed,
  markReportSyncing,
  saveReportOffline,
  scheduleReportRetry,
  OceanPulseDatabase,
} from "./database.js";
import { syncPendingReports, type SyncSession } from "./sync.js";

const payload = {
  category: "plastic",
  description: "Plastic debris on the shore",
  coordinates: { latitude: 36.8, longitude: 10.2 },
  observedAt: "2026-12-03T20:00:00.000Z",
};

const databases: OceanPulseDatabase[] = [];
function createDatabase() {
  const database = new OceanPulseDatabase("sync-test-" + crypto.randomUUID());
  databases.push(database);
  return database;
}

const session: SyncSession = { accountId: "account-a", accessToken: "test-token" };

afterEach(async () => {
  await Promise.all(databases.splice(0).map((database) => database.delete()));
});

describe("foreground outbox synchronization", () => {
  it("sends the stable idempotency key and acknowledges a valid server response", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "report-1", payload, database);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: "server-1", clientReportId: "report-1" }), { status: 201 }),
    );

    const result = await syncPendingReports({
      getSession: async () => session,
      fetcher,
      database,
    });

    expect(result).toMatchObject({ status: "completed", attempted: 1, synced: 1, retried: 0 });
    const [url, request] = fetcher.mock.calls[0]!;
    expect(url).toBe("/api/reports");
    expect(new Headers(request?.headers).get("Idempotency-Key")).toBe("report-1");
    expect(new Headers(request?.headers).get("Authorization")).toBe("Bearer test-token");
    expect(JSON.parse(String(request?.body))).toMatchObject({ ...payload, clientReportId: "report-1" });
    expect(await listOutbox("account-a", database)).toHaveLength(0);
    expect((await listLocalReports("account-a", database))[0]).toMatchObject({
      syncStatus: "synced",
      serverId: "server-1",
    });
  });

  it("continues after one report fails and preserves only the failed outbox item", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "a-report", payload, database);
    await saveReportOffline("account-a", "b-report", payload, database);
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "server-a", clientReportId: "a-report" }), { status: 201 }))
      .mockResolvedValueOnce(new Response("unavailable", { status: 503 }));

    const result = await syncPendingReports({
      getSession: async () => session,
      fetcher,
      database,
      now: () => Date.parse("2026-12-04T00:00:00.000Z"),
      random: () => 0.5,
    });

    expect(result).toMatchObject({ status: "completed", attempted: 2, synced: 1, retried: 1 });
    expect(await listOutbox("account-a", database)).toHaveLength(1);
    expect((await listOutbox("account-a", database))[0]?.clientReportId).toBe("b-report");
    expect((await listLocalReports("account-a", database)).find((row) => row.clientReportId === "a-report")?.syncStatus).toBe("synced");
    expect((await listLocalReports("account-a", database)).find((row) => row.clientReportId === "b-report")?.syncStatus).toBe("pending");
  });

  it("retries a lost acknowledgement with the same key and creates one server-side record", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "stable-report-id", payload, database);
    const serverRows = new Map<string, { id: string; clientReportId: string }>();
    const sentKeys: string[] = [];
    const fetcher = vi.fn<typeof fetch>(async (_input, init) => {
      const key = new Headers(init?.headers).get("Idempotency-Key") ?? "";
      sentKeys.push(key);
      let row = serverRows.get(key);
      if (!row) {
        row = { id: "server-row-1", clientReportId: key };
        serverRows.set(key, row);
      }
      if (sentKeys.length === 1) throw new TypeError("connection dropped after server commit");
      return new Response(JSON.stringify(row), { status: 200 });
    });

    const first = await syncPendingReports({
      getSession: async () => session,
      fetcher,
      database,
      now: () => Date.parse("2026-12-04T00:00:00.000Z"),
      random: () => 0.5,
    });
    const second = await syncPendingReports({
      getSession: async () => session,
      fetcher,
      database,
      now: () => Date.parse("2026-12-04T00:01:00.000Z"),
      random: () => 0.5,
    });

    expect(first.retried).toBe(1);
    expect(second.synced).toBe(1);
    expect(sentKeys).toEqual(["stable-report-id", "stable-report-id"]);
    expect(serverRows.size).toBe(1);
    expect(await listOutbox("account-a", database)).toHaveLength(0);
  });

  it("pauses on 401 and retains the queued report without using another account", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "report-1", payload, database);
    await saveReportOffline("account-a", "report-2", payload, database);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 401 }));

    const result = await syncPendingReports({
      getSession: async () => session,
      fetcher,
      database,
    });

    expect(result.status).toBe("auth-required");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(await listOutbox("account-a", database)).toHaveLength(2);
    expect((await listLocalReports("account-a", database)).every((row) => row.syncStatus === "pending")).toBe(true);
  });

  it("stops when the active account changes and never sends the next account's queue with the old token", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "a-report", payload, database);
    await saveReportOffline("account-a", "b-report", payload, database);
    const getSession = vi.fn<() => Promise<SyncSession | null>>()
      .mockResolvedValueOnce(session)
      .mockResolvedValueOnce(session)
      .mockResolvedValueOnce(session)
      .mockResolvedValueOnce({ accountId: "account-b", accessToken: "other-token" });
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: "server-a", clientReportId: "a-report" }), { status: 201 }),
    );

    const result = await syncPendingReports({ getSession, fetcher, database });

    expect(result.status).toBe("session-changed");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(await listOutbox("account-a", database)).toHaveLength(1);
  });

  it("keeps payload-mismatch conflicts locally for user attention", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "report-1", payload, database);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: "REPORT_IDEMPOTENCY_CONFLICT", message: "Payload mismatch." } }), { status: 409 }),
    );

    const result = await syncPendingReports({
      getSession: async () => session,
      fetcher,
      database,
    });

    expect(result.failed).toBe(1);
    expect(await listOutbox("account-a", database)).toHaveLength(1);
    expect((await listLocalReports("account-a", database))[0]).toMatchObject({
      syncStatus: "failed",
      lastError: "REPORT_IDEMPOTENCY_CONFLICT",
    });
  });


  it("does not treat an unknown 409 code as the known idempotency conflict", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "report-unknown-conflict", payload, database);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: "SOME_OTHER_CONFLICT" } }), { status: 409 }),
    );

    const result = await syncPendingReports({
      getSession: async () => session,
      fetcher,
      database,
    });

    expect(result.failed).toBe(1);
    expect(result.retried).toBe(0);
    expect((await listLocalReports("account-a", database))[0]).toMatchObject({
      syncStatus: "failed",
      lastError: "UNCLASSIFIED_CONFLICT:SOME_OTHER_CONFLICT",
    });
  });

  it("uses an atomic pending-only claim so concurrent tabs send one request", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "report-1", payload, database);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: "server-1", clientReportId: "report-1" }), { status: 201 }),
    );

    const results = await Promise.all([
      syncPendingReports({ getSession: async () => session, fetcher, database }),
      syncPendingReports({ getSession: async () => session, fetcher, database }),
    ]);

    expect(results.reduce((total, item) => total + item.attempted, 0)).toBe(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });


  it("clears a pending retry timer when an item becomes terminally failed", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "terminal-report", payload, database);
    await markReportSyncing("account-a", "terminal-report", database);
    await scheduleReportRetry(
      "account-a",
      "terminal-report",
      "2026-12-04T00:05:00.000Z",
      "NETWORK_ERROR",
      database,
    );

    await markReportFailed("account-a", "terminal-report", "VALIDATION_ERROR", database);

    const [report] = await listLocalReports("account-a", database);
    const [operation] = await listOutbox("account-a", database);
    expect(report?.syncStatus).toBe("failed");
    expect(operation?.retryAfter).toBeUndefined();
  });


  it("treats validation and forbidden responses as terminal without dropping local data", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "a-400", payload, database);
    await saveReportOffline("account-a", "b-422", payload, database);
    await saveReportOffline("account-a", "c-403", payload, database);
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "VALIDATION_ERROR" } }), { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "VALIDATION_ERROR" } }), { status: 422 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "FORBIDDEN" } }), { status: 403 }));

    const result = await syncPendingReports({
      getSession: async () => session,
      fetcher,
      database,
    });

    expect(result.failed).toBe(3);
    expect(result.retried).toBe(0);
    expect(await listOutbox("account-a", database)).toHaveLength(3);
    expect((await listLocalReports("account-a", database)).every((row) => row.syncStatus === "failed")).toBe(true);
  });

  it("honors Retry-After for rate-limited requests within the retry cap", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "rate-limited-report", payload, database);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: "RATE_LIMITED" } }), {
        status: 429,
        headers: { "Retry-After": "120" },
      }),
    );

    const result = await syncPendingReports({
      getSession: async () => session,
      fetcher,
      database,
      now: () => Date.parse("2026-12-04T00:00:00.000Z"),
    });

    expect(result.retried).toBe(1);
    expect((await listOutbox("account-a", database))[0]?.retryAfter).toBe("2026-12-04T00:02:00.000Z");
  });

  it("does not claim an item before its retry-after time", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "report-1", payload, database);
    await markReportSyncing("account-a", "report-1", database);
    const { scheduleReportRetry } = await import("./database.js");
    await scheduleReportRetry(
      "account-a",
      "report-1",
      "2026-12-04T00:05:00.000Z",
      "NETWORK_ERROR",
      database,
    );
    const fetcher = vi.fn<typeof fetch>();

    const result = await syncPendingReports({
      getSession: async () => session,
      fetcher,
      database,
      now: () => Date.parse("2026-12-04T00:00:00.000Z"),
    });

    expect(result.attempted).toBe(0);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
