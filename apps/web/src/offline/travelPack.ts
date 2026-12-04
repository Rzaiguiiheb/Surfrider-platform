import {
  saveQuizProgress,
  travelOfflineDatabase,
  type QuizProgressRecord,
  type TravelContentRecord,
  type TravelOfflineDatabase,
  type TravelPackSummary,
} from "./travelDatabase.js";

export interface OfflineContent<TPayload = unknown> {
  id: string;
  payload: TPayload;
}

export interface PrepareTraversalInput<TSpot = unknown, TEquipment = unknown, TFamily = unknown> {
  accountId: string;
  favoriteSpotIds: string[];
  spots: Array<OfflineContent<TSpot>>;
  equipmentCards: Array<OfflineContent<TEquipment>>;
  familyCards: Array<OfflineContent<TFamily>>;
  staticAssetUrls: string[];
}

export interface PrepareTraversalOptions {
  database?: TravelOfflineDatabase;
  cacheStorage?: Pick<CacheStorage, "open">;
  fetcher?: typeof fetch;
  origin?: string;
  cacheName?: string;
  now?: () => number;
}

const DEFAULT_CACHE_NAME = "ocean-pulse-shell-v1";

function validateContent<TPayload>(
  accountId: string,
  kind: TravelContentRecord["kind"],
  items: Array<OfflineContent<TPayload>>,
  savedAt: string,
): Array<TravelContentRecord<TPayload>> {
  const seen = new Set<string>();
  return items.map((item) => {
    if (!item.id.trim()) throw new Error("Offline content IDs must not be empty.");
    if (seen.has(item.id)) throw new Error("Duplicate offline content ID: " + item.id);
    seen.add(item.id);
    return {
      accountId,
      kind,
      itemId: item.id,
      payload: structuredClone(item.payload),
      savedAt,
    };
  });
}

/**
 * Saves the selected travel pack in IndexedDB and preloads same-origin Vite
 * assets into the shell cache used by the app service worker. API/auth data is
 * never accepted as a cacheable resource.
 */
export async function prepareTraversal<
  TSpot = unknown,
  TEquipment = unknown,
  TFamily = unknown,
>(
  input: PrepareTraversalInput<TSpot, TEquipment, TFamily>,
  options: PrepareTraversalOptions = {},
): Promise<TravelPackSummary> {
  if (!input.accountId.trim()) throw new Error("An account ID is required.");
  const favoriteIds = [...new Set(input.favoriteSpotIds)];
  if (favoriteIds.length !== input.favoriteSpotIds.length) {
    throw new Error("Favorite spot IDs must be unique.");
  }

  const now = options.now ?? Date.now;
  const savedAt = new Date(now()).toISOString();
  const spots = validateContent(input.accountId, "spot", input.spots, savedAt);
  const equipment = validateContent(input.accountId, "equipment", input.equipmentCards, savedAt);
  const familyCards = validateContent(input.accountId, "family-card", input.familyCards, savedAt);
  const availableSpotIds = new Set(spots.map((spot) => spot.itemId));
  for (const spotId of favoriteIds) {
    if (!availableSpotIds.has(spotId)) {
      throw new Error("A selected favorite spot is missing from the offline pack: " + spotId);
    }
  }

  const database = options.database ?? travelOfflineDatabase;
  const content = [...spots, ...equipment, ...familyCards];
  // These arrays represent the complete selection for this prepared crossing.
  // Replace only the travel-pack selection; quiz progress and decision history remain.
  await database.transaction("rw", database.content, database.favorites, async () => {
    await database.content.where("accountId").equals(input.accountId).delete();
    await database.favorites.where("accountId").equals(input.accountId).delete();
    if (content.length > 0) await database.content.bulkPut(content);
    if (favoriteIds.length > 0) {
      await database.favorites.bulkPut(favoriteIds.map((spotId) => ({
        accountId: input.accountId,
        spotId,
        savedAt,
      })));
    }
  });

  const origin = options.origin ?? (typeof location !== "undefined" ? location.origin : "http://localhost");
  const fetcher = options.fetcher ?? fetch;
  const cacheName = options.cacheName ?? DEFAULT_CACHE_NAME;
  const cacheStorage = options.cacheStorage ?? (typeof caches !== "undefined" ? caches : undefined);
  const failedAssetUrls: string[] = [];
  let cachedAssetCount = 0;

  if (input.staticAssetUrls.length > 0) {
    let cache: Cache | undefined;
    if (!cacheStorage) {
      failedAssetUrls.push(...input.staticAssetUrls);
    } else {
      try {
        cache = await cacheStorage.open(cacheName);
      } catch {
        failedAssetUrls.push(...input.staticAssetUrls);
      }
    }

    if (cache) {
      for (const assetUrl of input.staticAssetUrls) {
        try {
          const url = new URL(assetUrl, origin);
          if (
            url.origin !== origin ||
            url.username ||
            url.password ||
            url.search ||
            url.hash ||
            !url.pathname.startsWith("/assets/")
          ) {
            throw new Error("Only same-origin /assets/ resources may be preloaded.");
          }
          const response = await fetcher(url.href, {
            method: "GET",
            credentials: "same-origin",
            cache: "reload",
          });
          const cacheControl = response.headers.get("Cache-Control") ?? "";
          if (
            !response.ok ||
            response.type === "opaque" ||
            /no-store|private/i.test(cacheControl)
          ) {
            throw new Error("Static asset is not cacheable.");
          }
          await cache.put(url.href, response.clone());
          cachedAssetCount += 1;
        } catch {
          failedAssetUrls.push(assetUrl);
        }
      }
    }
  }

  const summary: TravelPackSummary = {
    accountId: input.accountId,
    preparedAt: new Date(now()).toISOString(),
    favoriteSpotCount: favoriteIds.length,
    equipmentCardCount: equipment.length,
    familyCardCount: familyCards.length,
    cachedAssetCount,
    failedAssetUrls,
    ready: failedAssetUrls.length === 0,
  };
  await database.packSummaries.put(summary);
  return summary;
}


export interface QuizAnswerCacheOptions {
  cacheStorage: Pick<CacheStorage, "open">;
  origin: string;
  database?: TravelOfflineDatabase;
}

function privateQuizCacheName(accountId: string): string {
  return "ocean-pulse-quiz-" + encodeURIComponent(accountId);
}

function quizAnswerCacheKey(
  record: Pick<QuizProgressRecord, "accountId" | "quizId" | "questionId">,
  origin: string,
): string {
  return new URL(
    "/offline-cache/quiz/" +
      encodeURIComponent(record.accountId) + "/" +
      encodeURIComponent(record.quizId) + "/" +
      encodeURIComponent(record.questionId),
    origin,
  ).href;
}

/** Mirrors a selected family-quiz answer into Cache API as required by Getlink. */
export async function cacheSelectedQuizAnswer(
  record: QuizProgressRecord,
  options: QuizAnswerCacheOptions,
): Promise<void> {
  if (!record.accountId.trim()) throw new Error("An account ID is required.");
  const cache = await options.cacheStorage.open(privateQuizCacheName(record.accountId));
  const response = new Response(JSON.stringify(record), {
    headers: { "Content-Type": "application/json" },
  });
  await cache.put(quizAnswerCacheKey(record, options.origin), response);
}

/** IndexedDB remains the source of truth; Cache API is an offline answer mirror. */
export async function saveQuizAnswerOffline(
  record: QuizProgressRecord,
  options: QuizAnswerCacheOptions,
): Promise<{ savedToIndexedDB: true; cachedInCacheAPI: boolean }> {
  await saveQuizProgress(record, options.database ?? travelOfflineDatabase);
  try {
    await cacheSelectedQuizAnswer(record, options);
    return { savedToIndexedDB: true, cachedInCacheAPI: true };
  } catch {
    return { savedToIndexedDB: true, cachedInCacheAPI: false };
  }
}

export async function readCachedQuizAnswer(
  identity: Pick<QuizProgressRecord, "accountId" | "quizId" | "questionId">,
  options: QuizAnswerCacheOptions,
): Promise<QuizProgressRecord | undefined> {
  if (!identity.accountId.trim()) return undefined;
  const cache = await options.cacheStorage.open(privateQuizCacheName(identity.accountId));
  const response = await cache.match(quizAnswerCacheKey(identity, options.origin));
  if (!response) return undefined;
  const record = (await response.json()) as QuizProgressRecord;
  return record.accountId === identity.accountId ? record : undefined;
}


/** Remove only this account's answer mirror on explicit sign-out. */
export async function clearQuizAnswerCache(
  accountId: string,
  cacheStorage: Pick<CacheStorage, "delete">,
): Promise<boolean> {
  if (!accountId.trim()) return false;
  return cacheStorage.delete(privateQuizCacheName(accountId));
}
