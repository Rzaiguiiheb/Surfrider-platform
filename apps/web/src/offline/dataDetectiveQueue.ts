import {
  travelOfflineDatabase,
  type DataDetectiveDecision,
  type TravelOfflineDatabase,
} from "./travelDatabase.js";

export interface DecisionSession {
  accountId: string;
  accessToken: string;
}

export type DecisionSyncStatus = "completed" | "auth-required" | "session-changed";

export interface DecisionSyncResult {
  status: DecisionSyncStatus;
  attempted: number;
  synced: number;
  retained: number;
}

export type DecisionSender<TPayload = unknown> = (
  decision: DataDetectiveDecision<TPayload>,
  session: DecisionSession,
) => Promise<void>;

function errorStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("status" in error)) return undefined;
  const status = (error as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
}

async function readSession(
  getSession: () => Promise<DecisionSession | null>,
): Promise<DecisionSession | null> {
  try {
    return await getSession();
  } catch {
    return null;
  }
}

export async function queueDataDetectiveDecision<TPayload>(
  accountId: string,
  payload: TPayload,
  database: TravelOfflineDatabase = travelOfflineDatabase,
  decisionId: string = crypto.randomUUID(),
): Promise<string> {
  if (!accountId.trim()) throw new Error("An account ID is required.");
  if (!decisionId.trim()) throw new Error("A stable decision ID is required.");

  await database.decisions.add({
    accountId,
    decisionId,
    payload: structuredClone(payload),
    status: "pending",
    attempts: 0,
    createdAt: new Date().toISOString(),
  });
  return decisionId;
}

export async function listDataDetectiveDecisions<TPayload = unknown>(
  accountId: string,
  database: TravelOfflineDatabase = travelOfflineDatabase,
): Promise<Array<DataDetectiveDecision<TPayload>>> {
  if (!accountId.trim()) return [];
  const rows = await database.decisions.where("accountId").equals(accountId).toArray();
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt)) as Array<
    DataDetectiveDecision<TPayload>
  >;
}

export async function recoverInterruptedDecisionSync(
  accountId: string,
  database: TravelOfflineDatabase = travelOfflineDatabase,
  nowMs = Date.now(),
  staleAfterMs = 2 * 60_000,
): Promise<number> {
  if (!accountId.trim()) return 0;
  const staleBefore = nowMs - staleAfterMs;
  return database.transaction("rw", database.decisions, async () => {
    return database.decisions
      .where("[accountId+status]")
      .equals([accountId, "syncing"])
      .filter((decision) => !decision.syncStartedAt || Date.parse(decision.syncStartedAt) <= staleBefore)
      .modify({ status: "pending", syncStartedAt: undefined });
  });
}

/**
 * The server adapter is injected because the Data Detective decision endpoint
 * is not yet part of the shared API contract. It must use decisionId as its
 * idempotency key. Stored payloads are unknown until the sender validates them.
 * Successful items are retained as synced history; failures
 * remain pending and do not block other decisions.
 */
export async function syncPendingDecisions(
  getSession: () => Promise<DecisionSession | null>,
  sender: DecisionSender<unknown>,
  database: TravelOfflineDatabase = travelOfflineDatabase,
  now = Date.now,
): Promise<DecisionSyncResult> {
  const initialSession = await readSession(getSession);
  if (!initialSession?.accountId || !initialSession.accessToken) {
    return { status: "auth-required", attempted: 0, synced: 0, retained: 0 };
  }
  const accountId = initialSession.accountId;
  await recoverInterruptedDecisionSync(accountId, database, now());

  const pending = await database.decisions
    .where("[accountId+status]")
    .equals([accountId, "pending"])
    .toArray();

  let attempted = 0;
  let synced = 0;
  let retained = 0;

  for (const decision of pending) {
    const beforeClaim = await readSession(getSession);
    if (!beforeClaim?.accessToken) {
      return { status: "auth-required", attempted, synced, retained };
    }
    if (beforeClaim.accountId !== accountId) {
      return { status: "session-changed", attempted, synced, retained };
    }

    const claimed = await database.transaction("rw", database.decisions, async () => {
      const key: [string, string] = [accountId, decision.decisionId];
      const current = await database.decisions.get(key);
      if (!current || current.status !== "pending") return false;
      await database.decisions.update(key, {
        status: "syncing",
        syncStartedAt: new Date(now()).toISOString(),
        attempts: current.attempts + 1,
        lastError: undefined,
      });
      return true;
    });
    if (!claimed) continue;
    attempted += 1;

    const activeSession = await readSession(getSession);
    if (!activeSession?.accessToken || activeSession.accountId !== accountId) {
      const accountChanged = Boolean(activeSession?.accountId && activeSession.accountId !== accountId);
      await database.decisions.update([accountId, decision.decisionId], {
        status: "pending",
        syncStartedAt: undefined,
        lastError: accountChanged ? "SESSION_CHANGED" : "AUTHENTICATION_REQUIRED",
      });
      return {
        status: accountChanged ? "session-changed" : "auth-required",
        attempted,
        synced,
        retained,
      };
    }

    try {
      await sender(decision, activeSession);
      await database.decisions.update([accountId, decision.decisionId], {
        status: "synced",
        syncStartedAt: undefined,
        syncedAt: new Date(now()).toISOString(),
        lastError: undefined,
      });
      synced += 1;
    } catch (error) {
      await database.decisions.update([accountId, decision.decisionId], {
        status: "pending",
        syncStartedAt: undefined,
        lastError: errorStatus(error) === 401 ? "AUTHENTICATION_REQUIRED" : "SYNC_FAILED",
      });
      retained += 1;
      if (errorStatus(error) === 401) {
        return { status: "auth-required", attempted, synced, retained };
      }
    }
  }

  return { status: "completed", attempted, synced, retained };
}
