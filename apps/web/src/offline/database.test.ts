import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import {
  acknowledgeReport,
  deleteAccountData,
  listLocalReports,
  listOutbox,
  markReportSyncing,
  recoverInterruptedSync,
  saveReportOffline,
  scheduleReportRetry,
  OceanPulseDatabase,
} from "./database.js";

const payload = {
  category: "plastic",
  description: "Plastic debris on the shore",
  coordinates: { latitude: 36.8, longitude: 10.2 },
  observedAt: "2026-12-03T20:00:00.000Z",
};

const databases: OceanPulseDatabase[] = [];
function createDatabase() {
  const database = new OceanPulseDatabase(`offline-test-${crypto.randomUUID()}`);
  databases.push(database);
  return database;
}

afterEach(async () => {
  await Promise.all(databases.splice(0).map((database) => database.delete()));
});

describe("offline report persistence", () => {
  it("atomically stores a report and an independent outbox snapshot", async () => {
    const database = createDatabase();
    const submitted = structuredClone(payload);

    await saveReportOffline("account-a", "report-1", submitted, database);
    submitted.description = "mutated after save";

    const [reports, outbox] = await Promise.all([
      listLocalReports("account-a", database),
      listOutbox("account-a", database),
    ]);

    expect(reports).toHaveLength(1);
    expect(outbox).toHaveLength(1);
    expect(reports[0]!.payload).toEqual(payload);
    expect(outbox[0]!.payload).toEqual(payload);
    expect(outbox[0]!.attempts).toBe(0);
  });

  it("isolates records between accounts and rejects duplicate IDs per account", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "same-id", payload, database);
    await saveReportOffline("account-b", "same-id", payload, database);

    await expect(
      saveReportOffline("account-a", "same-id", { ...payload, description: "changed" }, database),
    ).rejects.toThrow("already exists");

    expect(await listLocalReports("account-a", database)).toHaveLength(1);
    expect(await listLocalReports("account-b", database)).toHaveLength(1);
    expect(await listLocalReports("account-c", database)).toHaveLength(0);
  });

  it("acknowledges a report and removes its outbox entry together", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "report-1", payload, database);

    await expect(
      acknowledgeReport("account-a", "report-1", "server-1", database),
    ).resolves.toBeUndefined();

    const [reports, outbox] = await Promise.all([
      listLocalReports("account-a", database),
      listOutbox("account-a", database),
    ]);
    expect(reports[0]).toMatchObject({ syncStatus: "synced", serverId: "server-1" });
    expect(outbox).toHaveLength(0);
  });

  it("increments attempts and retains the operation after a transient failure", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "report-1", payload, database);
    expect(await markReportSyncing("account-a", "report-1", database)).toBe(true);

    await scheduleReportRetry(
      "account-a",
      "report-1",
      "2026-12-03T20:05:00.000Z",
      "Network unavailable",
      database,
    );

    const [reports, outbox] = await Promise.all([
      listLocalReports("account-a", database),
      listOutbox("account-a", database),
    ]);
    expect(reports[0]).toMatchObject({ syncStatus: "pending", lastError: "Network unavailable" });
    expect(outbox[0]).toMatchObject({ attempts: 1, retryAfter: "2026-12-03T20:05:00.000Z" });
  });

  it("recovers interrupted syncing records after restart", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "report-1", payload, database);
    const syncStartedAt = Date.parse("2026-12-04T00:00:00.000Z");
    await markReportSyncing("account-a", "report-1", database, syncStartedAt);

    // A recent claim belongs to another active tab and must not be stolen.
    expect(await recoverInterruptedSync("account-a", database, syncStartedAt + 30_000)).toBe(0);
    expect(await recoverInterruptedSync("account-a", database, syncStartedAt + 3 * 60_000)).toBe(1);
    expect((await listLocalReports("account-a", database))[0]!.syncStatus).toBe("pending");
    expect(await listOutbox("account-a", database)).toHaveLength(1);
  });

  it("deletes only the requested account's local records", async () => {
    const database = createDatabase();
    await saveReportOffline("account-a", "report-1", payload, database);
    await saveReportOffline("account-b", "report-2", payload, database);

    await deleteAccountData("account-a", database);

    expect(await listLocalReports("account-a", database)).toHaveLength(0);
    expect(await listLocalReports("account-b", database)).toHaveLength(1);
  });
});
