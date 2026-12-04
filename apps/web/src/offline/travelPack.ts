import {
  travelOfflineDatabase,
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
  await database.transaction("rw", database.content, database.favorites, async () => {
    await database.content.bulkPut(content);
    await database.favorites.bulkPut(favoriteIds.map((spotId) => ({
      accountId: input.accountId,
      spotId,
      savedAt,
    })));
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
