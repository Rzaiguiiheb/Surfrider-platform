import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getTravelPackSummary,
  listFavoriteSpotIds,
  listQuizProgress,
  listTravelContent,
  saveQuizProgress,
  TravelOfflineDatabase,
} from "./travelDatabase.js";
import {
  clearQuizAnswerCache,
  prepareTraversal,
  readCachedQuizAnswer,
  saveQuizAnswerOffline,
} from "./travelPack.js";
import { createConnectivityMonitor } from "./connectivity.js";
import {
  listDataDetectiveDecisions,
  queueDataDetectiveDecision,
  syncPendingDecisions,
} from "./dataDetectiveQueue.js";

const databases: TravelOfflineDatabase[] = [];
function createDatabase() {
  const database = new TravelOfflineDatabase("getlink-test-" + crypto.randomUUID());
  databases.push(database);
  return database;
}

const session = { accountId: "account-a", accessToken: "test-token" };

afterEach(async () => {
  await Promise.all(databases.splice(0).map((database) => database.delete()));
});

describe("Getlink offline travel pack", () => {
  it("stores selected content and favorites while caching only approved same-origin assets", async () => {
    const database = createDatabase();
    const cache = { put: vi.fn().mockResolvedValue(undefined) } as unknown as Cache;
    const cacheStorage = {
      open: vi.fn().mockResolvedValue(cache),
    } as unknown as Pick<CacheStorage, "open">;
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("static asset", { status: 200 }),
    );

    const summary = await prepareTraversal({
      accountId: "account-a",
      favoriteSpotIds: ["spot-1"],
      spots: [{ id: "spot-1", payload: { name: "Harbour Point" } }],
      equipmentCards: [{ id: "board-1", payload: { name: "Board guide" } }],
      familyCards: [{ id: "quiz-1", payload: { title: "Ocean quiz" } }],
      staticAssetUrls: [
        "/assets/app-shell-abc.js",
        "/api/reports",
        "https://external.example/assets/private.png",
      ],
    }, {
      database,
      cacheStorage,
      fetcher,
      origin: "https://ocean.test",
      now: () => Date.parse("2026-12-04T00:00:00.000Z"),
    });

    expect(summary).toMatchObject({
      accountId: "account-a",
      favoriteSpotCount: 1,
      equipmentCardCount: 1,
      familyCardCount: 1,
      cachedAssetCount: 1,
      ready: false,
    });
    expect(summary.failedAssetUrls).toEqual([
      "/api/reports",
      "https://external.example/assets/private.png",
    ]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(cache.put).toHaveBeenCalledWith(
      "https://ocean.test/assets/app-shell-abc.js",
      expect.any(Response),
    );
    expect(await listFavoriteSpotIds("account-a", database)).toEqual(["spot-1"]);
    expect(await listTravelContent("account-a", "equipment", database)).toHaveLength(1);
    expect(await listTravelContent("account-a", "family-card", database)).toHaveLength(1);
    expect(await getTravelPackSummary("account-a", database)).toMatchObject({ ready: false });
  });

  it("keeps quiz progress durable and isolated by account", async () => {
    const database = createDatabase();
    await saveQuizProgress({
      accountId: "account-a",
      quizId: "ocean-basics",
      questionId: "q-1",
      selectedAnswerId: "answer-b",
      answeredAt: "2026-12-04T00:00:00.000Z",
    }, database);

    expect(await listQuizProgress("account-a", database)).toHaveLength(1);
    expect(await listQuizProgress("account-b", database)).toHaveLength(0);
    expect(await listQuizProgress("account-a", database)).toMatchObject([
      { selectedAnswerId: "answer-b" },
    ]);
  });


  it("mirrors selected quiz answers into Cache API while keeping IndexedDB authoritative", async () => {
    const database = createDatabase();
    const cacheRows = new Map<string, Map<string, Response>>();
    const cacheStorage = {
      open: vi.fn(async (name: string) => {
        let rows = cacheRows.get(name);
        if (!rows) {
          rows = new Map<string, Response>();
          cacheRows.set(name, rows);
        }
        return {
          put: vi.fn(async (key: RequestInfo | URL, response: Response) => {
            rows!.set(String(key), response.clone());
          }),
          match: vi.fn(async (key: RequestInfo | URL) => rows!.get(String(key))?.clone()),
        } as unknown as Cache;
      }),
      delete: vi.fn(async (name: string) => cacheRows.delete(name)),
    } as unknown as CacheStorage;
    const answer = {
      accountId: "account-a",
      quizId: "ocean-basics",
      questionId: "q-2",
      selectedAnswerId: "answer-c",
      answeredAt: "2026-12-04T00:00:00.000Z",
    };

    const result = await saveQuizAnswerOffline(answer, {
      database,
      cacheStorage,
      origin: "https://ocean.test",
    });
    const cached = await readCachedQuizAnswer(answer, {
      database,
      cacheStorage,
      origin: "https://ocean.test",
    });
    const otherAccountAnswer = {
      ...answer,
      accountId: "account-b",
      selectedAnswerId: "answer-a",
    };
    await saveQuizAnswerOffline(otherAccountAnswer, {
      database,
      cacheStorage,
      origin: "https://ocean.test",
    });

    const otherAccountCached = await readCachedQuizAnswer(otherAccountAnswer, {
      database,
      cacheStorage,
      origin: "https://ocean.test",
    });

    expect(result).toEqual({ savedToIndexedDB: true, cachedInCacheAPI: true });
    expect(cached).toMatchObject({ selectedAnswerId: "answer-c" });
    expect(otherAccountCached).toMatchObject({ selectedAnswerId: "answer-a" });
    expect(cacheStorage.open).toHaveBeenCalledWith("ocean-pulse-quiz-account-a");
    expect(cacheStorage.open).toHaveBeenCalledWith("ocean-pulse-quiz-account-b");
    expect(await clearQuizAnswerCache("account-a", cacheStorage)).toBe(true);
    expect(await readCachedQuizAnswer(answer, { database, cacheStorage, origin: "https://ocean.test" })).toBeUndefined();
    expect(await readCachedQuizAnswer(otherAccountAnswer, { database, cacheStorage, origin: "https://ocean.test" })).toMatchObject({ selectedAnswerId: "answer-a" });
    expect(await listQuizProgress("account-a", database)).toMatchObject([
      { selectedAnswerId: "answer-c" },
    ]);
  });

  it("announces offline-to-online transitions once and can be disposed", () => {
    const eventTarget = new EventTarget();
    const onReconnect = vi.fn();
    const listener = vi.fn();
    const monitor = createConnectivityMonitor(onReconnect, eventTarget, false);
    monitor.subscribe(listener);

    eventTarget.dispatchEvent(new Event("online"));
    expect(monitor.getSnapshot()).toBe("online");
    eventTarget.dispatchEvent(new Event("offline"));
    eventTarget.dispatchEvent(new Event("online"));
    expect(onReconnect).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenCalledTimes(3);

    monitor.dispose();
    eventTarget.dispatchEvent(new Event("offline"));
    expect(monitor.getSnapshot()).toBe("online");
  });

  it("synchronizes Data Detective decisions independently and retains failed items", async () => {
    const database = createDatabase();
    await queueDataDetectiveDecision("account-a", { checkId: "check-1", decision: "accept" }, database, "11111111-1111-4111-8111-111111111111");
    await queueDataDetectiveDecision("account-a", { checkId: "check-2", decision: "review" }, database, "22222222-2222-4222-8222-222222222222");
    const sender = vi.fn(async (decision: { decisionId: string }) => {
      if (decision.decisionId === "22222222-2222-4222-8222-222222222222") throw new Error("temporary network failure");
    });

    const result = await syncPendingDecisions(
      async () => session,
      sender,
      database,
    );

    expect(result).toMatchObject({ status: "completed", attempted: 2, synced: 1, retained: 1 });
    const decisions = await listDataDetectiveDecisions("account-a", database);
    expect(decisions.find((item) => item.decisionId === "11111111-1111-4111-8111-111111111111")?.status).toBe("synced");
    expect(decisions.find((item) => item.decisionId === "22222222-2222-4222-8222-222222222222")).toMatchObject({
      status: "pending",
      lastError: "SYNC_FAILED",
    });
  });

  it("stops decision delivery when the signed-in account changes", async () => {
    const database = createDatabase();
    await queueDataDetectiveDecision("account-a", { checkId: "check-1" }, database, "11111111-1111-4111-8111-111111111111");
    await queueDataDetectiveDecision("account-a", { checkId: "check-2" }, database, "22222222-2222-4222-8222-222222222222");
    const getSession = vi.fn<() => Promise<typeof session | null>>()
      .mockResolvedValueOnce(session)
      .mockResolvedValueOnce(session)
      .mockResolvedValueOnce(session)
      .mockResolvedValueOnce({ accountId: "account-b", accessToken: "other-token" });
    const sender = vi.fn().mockResolvedValue(undefined);

    const result = await syncPendingDecisions(getSession, sender, database);

    expect(result.status).toBe("session-changed");
    expect(sender).toHaveBeenCalledTimes(1);
    expect((await listDataDetectiveDecisions("account-a", database)).filter((item) => item.status === "pending")).toHaveLength(1);
  });

  it("pauses decision delivery on authentication expiry without deleting the queue", async () => {
    const database = createDatabase();
    await queueDataDetectiveDecision("account-a", { checkId: "check-1" }, database, "11111111-1111-4111-8111-111111111111");
    const sender = vi.fn().mockRejectedValue(Object.assign(new Error("expired"), { status: 401 }));

    const result = await syncPendingDecisions(async () => session, sender, database);

    expect(result.status).toBe("auth-required");
    expect((await listDataDetectiveDecisions("account-a", database))[0]).toMatchObject({
      status: "pending",
      lastError: "AUTHENTICATION_REQUIRED",
    });
  });
});
