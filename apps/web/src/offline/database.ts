import Dexie, { type Table } from "dexie";

export type LocalSyncStatus = "pending" | "syncing" | "synced" | "failed";

/**
 * Persistence metadata only. The payload is deliberately opaque here:
 * packages/shared owns the eventual API wire contract.
 */
export interface LocalReport<TPayload = unknown> {
  accountId: string;
  clientReportId: string;
  payload: TPayload;
  syncStatus: LocalSyncStatus;
  createdAt: string;
  syncStartedAt?: string;
  serverId?: string;
  lastError?: string;
}

export interface OutboxOperation<TPayload = unknown> {
  accountId: string;
  clientReportId: string;
  payload: TPayload;
  attempts: number;
  createdAt: string;
  retryAfter?: string;
}

type CompoundKey = [string, string];

class OceanPulseDatabase extends Dexie {
  reports!: Table<LocalReport, CompoundKey>;
  outbox!: Table<OutboxOperation, CompoundKey>;

  constructor(name = "ocean-pulse") {
    super(name);
    this.version(1).stores({
      reports:
        "&[accountId+clientReportId], accountId, [accountId+syncStatus], createdAt",
      outbox:
        "&[accountId+clientReportId], accountId, [accountId+retryAfter], createdAt",
    });
  }
}

export const offlineDatabase = new OceanPulseDatabase();

function requireIdentity(accountId: string, clientReportId: string): void {
  if (!accountId.trim()) throw new Error("An authenticated account is required.");
  if (!clientReportId.trim()) throw new Error("clientReportId is required.");
}

/**
 * Persist the local report and its immutable outbox snapshot atomically.
 * A duplicate key is rejected rather than overwriting a submitted report.
 */
export async function saveReportOffline<TPayload>(
  accountId: string,
  clientReportId: string,
  payload: TPayload,
  database: OceanPulseDatabase = offlineDatabase,
): Promise<void> {
  requireIdentity(accountId, clientReportId);
  const payloadSnapshot = structuredClone(payload);
  const createdAt = new Date().toISOString();

  await database.transaction("rw", database.reports, database.outbox, async () => {
    const key: CompoundKey = [accountId, clientReportId];
    const existing = await database.reports.get(key);
    if (existing) {
      throw new Error("This report ID already exists for this account.");
    }

    await database.reports.add({
      accountId,
      clientReportId,
      payload: payloadSnapshot,
      syncStatus: "pending",
      createdAt,
    });
    await database.outbox.add({
      accountId,
      clientReportId,
      payload: structuredClone(payloadSnapshot),
      attempts: 0,
      createdAt,
    });
  });
}

export async function listLocalReports<TPayload = unknown>(
  accountId: string,
  database: OceanPulseDatabase = offlineDatabase,
): Promise<Array<LocalReport<TPayload>>> {
  if (!accountId.trim()) return [];
  const rows = await database.reports.where("accountId").equals(accountId).toArray();
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)) as Array<
    LocalReport<TPayload>
  >;
}

export async function listOutbox<TPayload = unknown>(
  accountId: string,
  database: OceanPulseDatabase = offlineDatabase,
): Promise<Array<OutboxOperation<TPayload>>> {
  if (!accountId.trim()) return [];
  return (await database.outbox
    .where("accountId")
    .equals(accountId)
    .toArray()) as Array<OutboxOperation<TPayload>>;
}

/**
 * Atomically claim a pending operation. IndexedDB read/write transactions
 * serialize across tabs, so only one tab can change pending -> syncing.
 */
export async function markReportSyncing(
  accountId: string,
  clientReportId: string,
  database: OceanPulseDatabase = offlineDatabase,
  nowMs = Date.now(),
): Promise<boolean> {
  requireIdentity(accountId, clientReportId);
  return database.transaction("rw", database.reports, database.outbox, async () => {
    const key: CompoundKey = [accountId, clientReportId];
    const report = await database.reports.get(key);
    const operation = await database.outbox.get(key);
    if (!report || !operation || report.syncStatus !== "pending") return false;

    if (operation.retryAfter && Date.parse(operation.retryAfter) > nowMs) return false;
    await database.reports.update(key, {
      syncStatus: "syncing",
      syncStartedAt: new Date(nowMs).toISOString(),
      lastError: undefined,
    });
    await database.outbox.update(key, { attempts: operation.attempts + 1 });
    return true;
  });
}

/**
 * Acknowledge a server response atomically: the local report becomes synced
 * and its outbox operation is removed together.
 */
export async function acknowledgeReport(
  accountId: string,
  clientReportId: string,
  serverId: string,
  database: OceanPulseDatabase = offlineDatabase,
): Promise<void> {
  requireIdentity(accountId, clientReportId);
  if (!serverId.trim()) throw new Error("A server report ID is required.");

  await database.transaction("rw", database.reports, database.outbox, async () => {
    const key: CompoundKey = [accountId, clientReportId];
    const report = await database.reports.get(key);
    if (!report) throw new Error("Cannot acknowledge a report that is not stored locally.");

    await database.reports.update(key, {
      syncStatus: "synced",
      syncStartedAt: undefined,
      serverId,
      lastError: undefined,
    });
    await database.outbox.delete(key);
  });
}

/** Retain the operation and return it to a retryable state after transient errors. */
export async function scheduleReportRetry(
  accountId: string,
  clientReportId: string,
  retryAfter: string,
  errorMessage: string,
  database: OceanPulseDatabase = offlineDatabase,
): Promise<void> {
  requireIdentity(accountId, clientReportId);
  await database.transaction("rw", database.reports, database.outbox, async () => {
    const key: CompoundKey = [accountId, clientReportId];
    const operation = await database.outbox.get(key);
    if (!operation) return;

    await database.reports.update(key, {
      syncStatus: "pending",
      syncStartedAt: undefined,
      lastError: errorMessage,
    });
    await database.outbox.update(key, { retryAfter });
  });
}

/** Pause delivery after 401 without discarding the queued report. */
export async function releaseReportForAuth(
  accountId: string,
  clientReportId: string,
  errorMessage: string,
  database: OceanPulseDatabase = offlineDatabase,
): Promise<void> {
  requireIdentity(accountId, clientReportId);
  await database.transaction("rw", database.reports, database.outbox, async () => {
    const key: CompoundKey = [accountId, clientReportId];
    const operation = await database.outbox.get(key);
    if (!operation) return;

    await database.reports.update(key, {
      syncStatus: "pending",
      syncStartedAt: undefined,
      lastError: errorMessage,
    });
    await database.outbox.update(key, { retryAfter: undefined });
  });
}

/** Stop automatic retries for terminal validation/conflict errors; keep data. */
export async function markReportFailed(
  accountId: string,
  clientReportId: string,
  errorMessage: string,
  database: OceanPulseDatabase = offlineDatabase,
): Promise<void> {
  requireIdentity(accountId, clientReportId);
  await database.transaction("rw", database.reports, database.outbox, async () => {
    await database.reports.update([accountId, clientReportId], {
      syncStatus: "failed",
      syncStartedAt: undefined,
      lastError: errorMessage,
    });
    await database.outbox.update([accountId, clientReportId], { retryAfter: undefined });
  });
}

/**
 * Recover only stale in-flight rows. This prevents a second tab starting a
 * sync pass from resetting another tab's currently active request to pending.
 */
export async function recoverInterruptedSync(
  accountId: string,
  database: OceanPulseDatabase = offlineDatabase,
  nowMs = Date.now(),
  staleAfterMs = 2 * 60_000,
): Promise<number> {
  if (!accountId.trim()) return 0;
  const staleBefore = nowMs - staleAfterMs;
  return database.transaction("rw", database.reports, async () => {
    return database.reports
      .where("[accountId+syncStatus]")
      .equals([accountId, "syncing"])
      .filter((report) => !report.syncStartedAt || Date.parse(report.syncStartedAt) <= staleBefore)
      .modify({ syncStatus: "pending", syncStartedAt: undefined });
  });
}

/** Test helper; production callers should never clear another account's data. */
export async function deleteAccountData(
  accountId: string,
  database: OceanPulseDatabase = offlineDatabase,
): Promise<void> {
  if (!accountId.trim()) return;
  await database.transaction("rw", database.reports, database.outbox, async () => {
    await database.reports.where("accountId").equals(accountId).delete();
    await database.outbox.where("accountId").equals(accountId).delete();
  });
}

export { OceanPulseDatabase };
