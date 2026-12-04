import {
  acknowledgeReport,
  listOutbox,
  markReportFailed,
  markReportSyncing,
  recoverInterruptedSync,
  releaseReportForAuth,
  scheduleReportRetry,
  offlineDatabase,
  type OceanPulseDatabase,
} from "./database.js";

export interface SyncSession {
  accountId: string;
  accessToken: string;
}

export type SyncRunStatus = "completed" | "auth-required" | "session-changed" | "aborted";

export interface SyncRunResult {
  status: SyncRunStatus;
  attempted: number;
  synced: number;
  retried: number;
  failed: number;
}

export interface SyncOptions<TPayload extends Record<string, unknown>> {
  getSession: () => Promise<SyncSession | null>;
  fetcher?: typeof fetch;
  apiUrl?: string;
  database?: OceanPulseDatabase;
  now?: () => number;
  random?: () => number;
  signal?: AbortSignal;
}

const BASE_BACKOFF_MS = 2_000;
const MAX_BACKOFF_MS = 15 * 60_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await response.json();
    return isRecord(value) ? value : {};
  } catch {
    return {};
  }
}

function errorDetails(body: Record<string, unknown>, status: number): string {
  const nested = isRecord(body.error) ? body.error : body;
  const code = typeof nested.code === "string" ? nested.code : "HTTP_" + status;
  return code.slice(0, 120);
}

function retryAt(
  attempts: number,
  now: number,
  random: () => number,
  retryAfterHeader?: string | null,
): string {
  if (retryAfterHeader) {
    const seconds = Number(retryAfterHeader);
    const headerTime = Number.isFinite(seconds) && seconds > 0
      ? now + seconds * 1_000
      : Date.parse(retryAfterHeader);
    if (Number.isFinite(headerTime) && headerTime > now) {
      return new Date(Math.min(headerTime, now + MAX_BACKOFF_MS)).toISOString();
    }
  }

  const exponent = Math.min(Math.max(attempts - 1, 0), 16);
  const base = Math.min(BASE_BACKOFF_MS * 2 ** exponent, MAX_BACKOFF_MS);
  const jitter = 0.5 + Math.min(Math.max(random(), 0), 1);
  return new Date(now + Math.min(base * jitter, MAX_BACKOFF_MS)).toISOString();
}

function makeResult(
  status: SyncRunStatus,
  attempted: number,
  synced: number,
  retried: number,
  failed: number,
): SyncRunResult {
  return { status, attempted, synced, retried, failed };
}

async function currentSession(
  getSession: () => Promise<SyncSession | null>,
): Promise<SyncSession | null> {
  try {
    return await getSession();
  } catch {
    return null;
  }
}

/**
 * Foreground, account-scoped at-least-once delivery. Server idempotency is
 * required to make retries safe after a lost acknowledgement.
 */
export async function syncPendingReports<TPayload extends Record<string, unknown>>(
  options: SyncOptions<TPayload>,
): Promise<SyncRunResult> {
  const database = options.database ?? offlineDatabase;
  const fetcher = options.fetcher ?? fetch;
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;

  const initialSession = await currentSession(options.getSession);
  if (!initialSession?.accountId || !initialSession.accessToken) {
    return makeResult("auth-required", 0, 0, 0, 0);
  }
  const accountId = initialSession.accountId;

  await recoverInterruptedSync(accountId, database, now());
  const operations = await listOutbox<TPayload>(accountId, database);

  let attempted = 0;
  let synced = 0;
  let retried = 0;
  let failed = 0;

  for (const operation of operations) {
    if (options.signal?.aborted) {
      return makeResult("aborted", attempted, synced, retried, failed);
    }

    const beforeClaim = await currentSession(options.getSession);
    if (!beforeClaim?.accessToken) {
      return makeResult("auth-required", attempted, synced, retried, failed);
    }
    if (beforeClaim.accountId !== accountId) {
      return makeResult("session-changed", attempted, synced, retried, failed);
    }

    const claimed = await markReportSyncing(accountId, operation.clientReportId, database, now());
    if (!claimed) continue;
    attempted += 1;

    const activeSession = await currentSession(options.getSession);
    if (!activeSession?.accessToken) {
      await releaseReportForAuth(accountId, operation.clientReportId, "Authentication required.", database);
      return makeResult("auth-required", attempted, synced, retried, failed);
    }
    if (activeSession.accountId !== accountId) {
      await releaseReportForAuth(accountId, operation.clientReportId, "Account changed before synchronization.", database);
      return makeResult("session-changed", attempted, synced, retried, failed);
    }
    if (options.signal?.aborted) {
      await releaseReportForAuth(accountId, operation.clientReportId, "Synchronization paused.", database);
      return makeResult("aborted", attempted, synced, retried, failed);
    }

    if (!isRecord(operation.payload)) {
      await markReportFailed(accountId, operation.clientReportId, "INVALID_LOCAL_PAYLOAD", database);
      failed += 1;
      continue;
    }
    if (
      "clientReportId" in operation.payload &&
      operation.payload.clientReportId !== operation.clientReportId
    ) {
      await markReportFailed(accountId, operation.clientReportId, "LOCAL_IDEMPOTENCY_KEY_MISMATCH", database);
      failed += 1;
      continue;
    }

    const requestBody = {
      ...operation.payload,
      clientReportId: operation.clientReportId,
    };
    const request: RequestInit = {
      method: "POST",
      headers: {
        Authorization: "Bearer " + activeSession.accessToken,
        "Content-Type": "application/json",
        "Idempotency-Key": operation.clientReportId,
      },
      body: JSON.stringify(requestBody),
      credentials: "same-origin",
      cache: "no-store",
    };
    if (options.signal) request.signal = options.signal;

    let response: Response;
    try {
      response = await fetcher(options.apiUrl ?? "/api/reports", request);
    } catch {
      if (options.signal?.aborted) {
        await releaseReportForAuth(accountId, operation.clientReportId, "Synchronization paused.", database);
        return makeResult("aborted", attempted, synced, retried, failed);
      }
      const retryAfter = retryAt(operation.attempts + 1, now(), random);
      await scheduleReportRetry(
        accountId,
        operation.clientReportId,
        retryAfter,
        "NETWORK_ERROR",
        database,
      );
      retried += 1;
      continue;
    }

    const body = await readJson(response);

    if (response.status === 401) {
      await releaseReportForAuth(accountId, operation.clientReportId, "AUTHENTICATION_REQUIRED", database);
      return makeResult("auth-required", attempted, synced, retried, failed);
    }

    if (response.status === 200 || response.status === 201) {
      const serverId = typeof body.id === "string" ? body.id : "";
      const responseClientId = typeof body.clientReportId === "string" ? body.clientReportId : "";
      if (serverId && responseClientId === operation.clientReportId) {
        await acknowledgeReport(accountId, operation.clientReportId, serverId, database);
        synced += 1;
      } else {
        await scheduleReportRetry(
          accountId,
          operation.clientReportId,
          retryAt(operation.attempts + 1, now(), random),
          "INVALID_SERVER_ACKNOWLEDGEMENT",
          database,
        );
        retried += 1;
      }
      continue;
    }

    if (response.status === 409) {
      const conflictCode = errorDetails(body, response.status);
      const storedCode = conflictCode === "REPORT_IDEMPOTENCY_CONFLICT"
        ? conflictCode
        : "UNCLASSIFIED_CONFLICT:" + conflictCode;
      await markReportFailed(accountId, operation.clientReportId, storedCode, database);
      failed += 1;
      continue;
    }

    if (response.status === 408 || response.status === 429 || response.status >= 500) {
      await scheduleReportRetry(
        accountId,
        operation.clientReportId,
        retryAt(operation.attempts + 1, now(), random, response.headers.get("Retry-After")),
        errorDetails(body, response.status),
        database,
      );
      retried += 1;
      continue;
    }

    await markReportFailed(
      accountId,
      operation.clientReportId,
      errorDetails(body, response.status),
      database,
    );
    failed += 1;
  }

  return makeResult("completed", attempted, synced, retried, failed);
}
