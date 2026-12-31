/**
 * Server-side Arkiv public client for querying Rabdi.
 *
 * Query capabilities preserved across the SDK 1.x migration:
 * - Numeric u64 time-range queries via gt()/lt() on createdAt
 * - Offset pagination with count-based hasNextPage
 * - Combinable filters (owner + type + time range + search)
 * - In-memory caching with TTL for repeated queries
 */

import { createPublicClient } from "@arkiv-network/sdk";
import { rabdi } from "@arkiv-network/sdk/chains";
import { and, desc, eq, gt, lt, type Expression } from "@arkiv-network/sdk/query";
import {
  addr,
  key as arkivKey,
  SCHEMA_ATTRIBUTE,
  str,
  u64,
  type ArkivValue,
} from "@arkiv-network/sdk/schema";
import { http } from "viem";
import { PROJECT_ATTRIBUTE } from "./arkiv-constants";
import {
  arkivValueToPrimitive,
  decodeJsonPayload,
  HUMANITY_CERTIFICATE_SCHEMA_NAME,
  VOICE_INSIGHT_SCHEMA_NAME,
} from "./arkiv-schema";

/**
 * Simple in-memory cache for Arkiv query results.
 * Reduces RPC calls for frequently accessed queries.
 */
class ArkivQueryCache {
  private cache = new Map<string, { result: QueryResult; expiresAt: number }>();
  private lastCleanup = Date.now();
  private readonly CLEANUP_INTERVAL = 5 * 60 * 1000; // 5 minutes
  private readonly TTL = 30 * 1000; // 30 seconds — short TTL since data changes

  private getCacheKey(endpoint: string, filters: object): string {
    return `${endpoint}:${JSON.stringify(filters)}`;
  }

  get(endpoint: string, filters: object): QueryResult | undefined {
    this.maybeCleanup();
    const key = this.getCacheKey(endpoint, filters);
    const entry = this.cache.get(key);
    if (entry && entry.expiresAt > Date.now()) {
      return entry.result;
    }
    return undefined;
  }

  set(endpoint: string, filters: object, result: QueryResult): void {
    const key = this.getCacheKey(endpoint, filters);
    this.cache.set(key, {
      result,
      expiresAt: Date.now() + this.TTL,
    });
  }

  invalidate(): void {
    this.cache.clear();
  }

  private maybeCleanup(): void {
    const now = Date.now();
    if (now - this.lastCleanup < this.CLEANUP_INTERVAL) return;
    for (const [key, entry] of this.cache) {
      if (entry.expiresAt < now) {
        this.cache.delete(key);
      }
    }
    this.lastCleanup = now;
  }
}

const queryCache = new ArkivQueryCache();

function getPublicClient() {
  return createPublicClient({
    chain: rabdi({ accessKey: process.env.ARKIV_ACCESS_KEY ?? "" }),
    transport: http(),
  });
}

export interface QueryFilters {
  ownerAddress?: string;
  /** Filter entities created after this timestamp (ms) */
  createdAfter?: number;
  /** Filter entities created before this timestamp (ms) */
  createdBefore?: number;
  /** Full-text search on title attribute (client-side fallback) */
  searchTerm?: string;
  /** Max results per page */
  limit?: number;
  offset?: number;
}

export interface QueryResult {
  entities: {
    key: string;
    payload: Record<string, unknown>;
    attributes: { key: string; value: string | number }[];
    owner?: string;
    creator?: string;
  }[];
  hasNextPage: boolean;
  /**
   * Fetches the next page of results by advancing the underlying query offset.
   * Returns the newly fetched entities and whether more pages exist.
   */
  nextPage?: () => Promise<{ entities: QueryResult["entities"]; hasNextPage: boolean }>;
}

type RawEntityRow = {
  $key: `0x${string}`;
  $owner?: `0x${string}`;
  $creator?: `0x${string}`;
  $attributes?: Readonly<Record<string, ArkivValue>>;
};

const OUTPUT_ATTRIBUTE_KEYS = [
  "project",
  "entityType",
  "ownerAddress",
  "title",
  "createdAt",
  "parentInsightId",
  "status",
  "badge",
] as const;

function mapEntity(row: RawEntityRow): QueryResult["entities"][number] {
  const attributes = row.$attributes ?? {};
  return {
    key: row.$key,
    payload: decodeJsonPayload(attributes.payload),
    attributes: OUTPUT_ATTRIBUTE_KEYS.flatMap((key) => {
      const value = attributes[key];
      return value ? [{ key, value: arkivValueToPrimitive(value) }] : [];
    }),
    owner: row.$owner,
    creator: row.$creator,
  };
}

function baseExpressions(
  schemaName: string,
  entityType: string,
  filters: QueryFilters
): Expression[] {
  const expressions: Expression[] = [
    eq(SCHEMA_ATTRIBUTE, str(schemaName)),
    eq("project", PROJECT_ATTRIBUTE),
    eq("entityType", entityType),
  ];

  if (filters.ownerAddress) {
    expressions.push(eq("$owner", addr(filters.ownerAddress.toLowerCase())));
  }
  if (filters.createdAfter !== undefined && Number.isFinite(filters.createdAfter)) {
    expressions.push(gt("createdAt", u64(filters.createdAfter)));
  }
  if (filters.createdBefore !== undefined && Number.isFinite(filters.createdBefore)) {
    expressions.push(lt("createdAt", u64(filters.createdBefore)));
  }

  return expressions;
}

function pageLimit(input: number | undefined): number {
  if (input === undefined || !Number.isFinite(input)) return 50;
  return Math.min(Math.max(Math.floor(input), 1), 100);
}

function pageOffset(input: number | undefined): number {
  if (input === undefined || !Number.isFinite(input)) return 0;
  return Math.max(Math.floor(input), 0);
}

async function fetchInsightPage(filters: QueryFilters, offset: number): Promise<QueryResult> {
  const limit = pageLimit(filters.limit);
  const result = await getPublicClient().query(and(baseExpressions(
    VOICE_INSIGHT_SCHEMA_NAME,
    "VoiceInsight",
    filters
  )), {
    select: { $key: true, $owner: true, $creator: true, $attributes: true } as const,
    orderBy: desc("createdAt", "u64"),
    limit,
    offset,
    count: true,
  });

  const rawEntities = result.entities.map((row) => mapEntity(row as RawEntityRow));
  let entities = rawEntities;

  if (filters.searchTerm) {
    const term = filters.searchTerm.toLowerCase();
    entities = rawEntities.filter((entity) => {
      const titleAttr = entity.attributes.find((attr) => attr.key === "title");
      const title = String(titleAttr?.value ?? "").toLowerCase();
      return title.includes(term);
    });
  }

  const total = result.count === undefined ? undefined : Number(result.count);
  const covered = offset + rawEntities.length;
  const hasNextPage = total === undefined ? rawEntities.length === limit : covered < total;

  return {
    entities,
    hasNextPage,
    nextPage: hasNextPage
      ? async () => {
          const next = await fetchInsightPage(filters, offset + limit);
          return { entities: next.entities, hasNextPage: next.hasNextPage };
        }
      : undefined,
  };
}

async function fetchCertificatePage(
  filters: QueryFilters & { parentInsightId?: string },
  offset: number
): Promise<QueryResult> {
  const limit = pageLimit(filters.limit);
  const expressions = baseExpressions(
    HUMANITY_CERTIFICATE_SCHEMA_NAME,
    "HumanityCertificate",
    filters
  );
  if (filters.parentInsightId) {
    expressions.push(eq("parentInsightId", arkivKey(filters.parentInsightId as `0x${string}`)));
  }

  const result = await getPublicClient().query(and(expressions), {
    select: { $key: true, $owner: true, $creator: true, $attributes: true } as const,
    orderBy: desc("createdAt", "u64"),
    limit,
    offset,
    count: true,
  });

  const rawEntities = result.entities.map((row) => mapEntity(row as RawEntityRow));
  let entities = rawEntities;

  if (filters.searchTerm) {
    const term = filters.searchTerm.toLowerCase();
    entities = rawEntities.filter((entity) => {
      const badgeAttr = entity.attributes.find((attr) => attr.key === "badge");
      const badge = String(badgeAttr?.value ?? "").toLowerCase();
      return badge.includes(term);
    });
  }

  const total = result.count === undefined ? undefined : Number(result.count);
  const covered = offset + rawEntities.length;
  const hasNextPage = total === undefined ? rawEntities.length === limit : covered < total;

  return {
    entities,
    hasNextPage,
    nextPage: hasNextPage
      ? async () => {
          const next = await fetchCertificatePage(filters, offset + limit);
          return { entities: next.entities, hasNextPage: next.hasNextPage };
        }
      : undefined,
  };
}

export async function queryVoiceInsights(
  filters: QueryFilters = {}
): Promise<QueryResult> {
  const cacheKey = "queryVoiceInsights";
  const useCache = !filters.ownerAddress;

  if (useCache) {
    const cached = queryCache.get(cacheKey, filters);
    if (cached) {
      return cached;
    }
  }

  const output = await fetchInsightPage(filters, pageOffset(filters.offset));
  if (useCache) {
    queryCache.set(cacheKey, filters, output);
  }
  return output;
}

export async function queryHumanityCertificates(
  filters: QueryFilters & { parentInsightId?: string } = {}
): Promise<QueryResult> {
  const cacheKey = "queryHumanityCertificates";
  const useCache = !filters.ownerAddress;

  if (useCache) {
    const cached = queryCache.get(cacheKey, filters);
    if (cached) {
      return cached;
    }
  }

  const output = await fetchCertificatePage(filters, pageOffset(filters.offset));
  if (useCache) {
    queryCache.set(cacheKey, filters, output);
  }
  return output;
}
