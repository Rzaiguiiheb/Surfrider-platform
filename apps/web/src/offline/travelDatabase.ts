import Dexie, { type Table } from "dexie";

export type TravelContentKind = "spot" | "equipment" | "family-card";
export type DecisionSyncStatus = "pending" | "syncing" | "synced" | "failed";

export interface TravelContentRecord<TPayload = unknown> {
  accountId: string;
  kind: TravelContentKind;
  itemId: string;
  payload: TPayload;
  savedAt: string;
}

export interface FavoriteSpotRecord {
  accountId: string;
  spotId: string;
  savedAt: string;
}

export interface QuizProgressRecord {
  accountId: string;
  quizId: string;
  questionId: string;
  selectedAnswerId: string;
  answeredAt: string;
}

export interface DataDetectiveDecision<TPayload = unknown> {
  accountId: string;
  decisionId: string;
  payload: TPayload;
  status: DecisionSyncStatus;
  attempts: number;
  createdAt: string;
  syncStartedAt?: string;
  syncedAt?: string;
  lastError?: string;
}

export interface TravelPackSummary {
  accountId: string;
  preparedAt: string;
  favoriteSpotCount: number;
  equipmentCardCount: number;
  familyCardCount: number;
  cachedAssetCount: number;
  failedAssetUrls: string[];
  ready: boolean;
}

export class TravelOfflineDatabase extends Dexie {
  content!: Table<TravelContentRecord, [string, string, string]>;
  favorites!: Table<FavoriteSpotRecord, [string, string]>;
  quizProgress!: Table<QuizProgressRecord, [string, string, string]>;
  decisions!: Table<DataDetectiveDecision, [string, string]>;
  packSummaries!: Table<TravelPackSummary, string>;

  constructor(name = "ocean-pulse-travel") {
    super(name);
    this.version(1).stores({
      content: "&[accountId+kind+itemId], accountId, [accountId+kind], savedAt",
      favorites: "&[accountId+spotId], accountId, spotId",
      quizProgress: "&[accountId+quizId+questionId], accountId, [accountId+quizId], answeredAt",
      decisions: "&[accountId+decisionId], accountId, [accountId+status], createdAt",
      packSummaries: "&accountId, preparedAt",
    });
  }
}

export const travelOfflineDatabase = new TravelOfflineDatabase();

function requireAccount(accountId: string): void {
  if (!accountId.trim()) throw new Error("An account ID is required.");
}

export async function listTravelContent<TPayload = unknown>(
  accountId: string,
  kind: TravelContentKind,
  database: TravelOfflineDatabase = travelOfflineDatabase,
): Promise<Array<TravelContentRecord<TPayload>>> {
  if (!accountId.trim()) return [];
  return (await database.content
    .where("[accountId+kind]")
    .equals([accountId, kind])
    .toArray()) as Array<TravelContentRecord<TPayload>>;
}

export async function listFavoriteSpotIds(
  accountId: string,
  database: TravelOfflineDatabase = travelOfflineDatabase,
): Promise<string[]> {
  if (!accountId.trim()) return [];
  const rows = await database.favorites.where("accountId").equals(accountId).toArray();
  return rows.map((row) => row.spotId);
}

export async function saveQuizProgress(
  record: QuizProgressRecord,
  database: TravelOfflineDatabase = travelOfflineDatabase,
): Promise<void> {
  requireAccount(record.accountId);
  if (!record.quizId.trim() || !record.questionId.trim() || !record.selectedAnswerId.trim()) {
    throw new Error("Quiz, question and selected answer IDs are required.");
  }
  await database.quizProgress.put(structuredClone(record));
}

export async function listQuizProgress(
  accountId: string,
  database: TravelOfflineDatabase = travelOfflineDatabase,
): Promise<QuizProgressRecord[]> {
  if (!accountId.trim()) return [];
  return database.quizProgress.where("accountId").equals(accountId).toArray();
}

export async function getTravelPackSummary(
  accountId: string,
  database: TravelOfflineDatabase = travelOfflineDatabase,
): Promise<TravelPackSummary | undefined> {
  if (!accountId.trim()) return undefined;
  return database.packSummaries.get(accountId);
}
