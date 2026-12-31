/**
 * Server-side Arkiv Rabdi service.
 * Uses a server wallet for write operations, then transfers entity ownership to
 * the contributor wallet so the user controls the evidence entity.
 *
 * Migration notes for Rabdi / SDK 1.x:
 * 1. Entities are written through typed schemas rather than the legacy payload API.
 * 2. The full analysis artifact is stored in a non-indexed bytes `payload` column;
 *    queryable metadata lives in typed indexed columns.
 * 3. Rabdi initial lifetimes are capped at about 182 days. Long-term evidence uses
 *    the maximum initial lifetime plus permissionless extension so it can be renewed.
 * 4. createdAt remains numeric (u64 milliseconds) to preserve time-range queries.
 */

import { createWalletClient, ExpirationTime, type Expiry } from "@arkiv-network/sdk";
import { rabdi } from "@arkiv-network/sdk/chains";
import { http } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import {
  buildHumanityCertificateValues,
  buildVoiceInsightValues,
  HumanityCertificateSchema,
  VoiceInsightSchema,
} from "./arkiv-schema";
export { PROJECT_ATTRIBUTE, ARKIV_EXPLORER_BASE, EXPIRY_CONFIG, getExpiryCountdown, getArkivExplorerUrl, getArkivTxExplorerUrl } from "./arkiv-constants";

/** Working memory expiration: short-term drafts / scratchpad */
export const EXPIRY_WORKING = ExpirationTime.fromDays(30);
/** Archive expiration: Rabdi's maximum initial lifetime; renewable by design */
const EXPIRY_ARCHIVE = ExpirationTime.max();
/** Certificate expiration: Rabdi's maximum initial lifetime; renewable by design */
const EXPIRY_PERMANENT = ExpirationTime.max();

const RENEWABLE_EVIDENCE_FLAGS = { permissionlessExtension: true } as const;

/**
 * Idempotency cache for Arkiv write operations.
 * Prevents duplicate entity creation when the same Idempotency-Key is reused.
 */
class ArkivIdempotencyCache {
  private cache = new Map<string, { result: Record<string, unknown>; expiresAt: number }>();
  private lastCleanup = Date.now();
  private readonly CLEANUP_INTERVAL = 60 * 60 * 1000; // 1 hour
  private readonly TTL = 24 * 60 * 60 * 1000; // 24 hours

  get(key: string): { result: Record<string, unknown>; expiresAt: number } | undefined {
    this.maybeCleanup();
    return this.cache.get(key);
  }

  set(key: string, result: Record<string, unknown>): void {
    this.cache.set(key, {
      result,
      expiresAt: Date.now() + this.TTL,
    });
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

/** Shared idempotency cache instance */
export const arkivIdempotencyCache = new ArkivIdempotencyCache();

function getArkivChain() {
  return rabdi({ accessKey: process.env.ARKIV_ACCESS_KEY ?? "" });
}

function getWalletClient() {
  // Server-only signing key. Never accept a NEXT_PUBLIC fallback: anything
  // with that prefix is bundled into client JavaScript.
  const privateKey = process.env.ARKIV_PRIVATE_KEY;
  if (!privateKey) {
    throw new Error(
      "ARKIV_PRIVATE_KEY not configured. Add it to .env.local to enable Arkiv writes."
    );
  }
  if (!privateKey.startsWith("0x")) {
    throw new Error("ARKIV_PRIVATE_KEY must be a hex string starting with 0x");
  }
  return createWalletClient({
    chain: getArkivChain(),
    transport: http(),
    account: privateKeyToAccount(privateKey as `0x${string}`),
  });
}

type WriteOptions = { expiry?: Expiry };

/**
 * Create a VoiceInsight entity, then transfer ownership to the user's wallet.
 */
export async function createVoiceInsightEntity(
  payload: Record<string, unknown>,
  ownerAddress: string,
  options: WriteOptions = {}
): Promise<{ entityKey: string; txHash: string }> {
  const client = getWalletClient();
  const owner = ownerAddress.toLowerCase();
  const title = String(payload.title || "Untitled");

  const result = await client.createEntity(
    VoiceInsightSchema,
    buildVoiceInsightValues(payload, owner, title),
    {
      expiration: options.expiry ?? EXPIRY_ARCHIVE,
      flags: RENEWABLE_EVIDENCE_FLAGS,
    }
  );

  const ownershipResult = await client.changeOwnership({
    entityKey: result.entityKey,
    newOwner: owner as `0x${string}`,
  });

  return {
    entityKey: result.entityKey,
    txHash: ownershipResult.txHash,
  };
}

/**
 * Create a HumanityCertificate entity linked to a parent VoiceInsight,
 * then transfer ownership to the user's wallet.
 */
export async function createHumanityCertificateEntity(
  payload: Record<string, unknown>,
  parentInsightId: string,
  ownerAddress: string,
  options: WriteOptions = {}
): Promise<{ entityKey: string; txHash: string }> {
  const client = getWalletClient();
  const owner = ownerAddress.toLowerCase();

  const result = await client.createEntity(
    HumanityCertificateSchema,
    buildHumanityCertificateValues(payload, parentInsightId, owner),
    {
      expiration: options.expiry ?? EXPIRY_PERMANENT,
      flags: RENEWABLE_EVIDENCE_FLAGS,
    }
  );

  const ownershipResult = await client.changeOwnership({
    entityKey: result.entityKey,
    newOwner: owner as `0x${string}`,
  });

  return {
    entityKey: result.entityKey,
    txHash: ownershipResult.txHash,
  };
}

/**
 * Batch create a VoiceInsight + HumanityCertificate pair and transfer
 * ownership of both to the user's wallet. The certificate is patched with the
 * parent insight key after creation because that key is only knowable once the
 * create transaction lands; prediction is unsafe when serverless writes can race.
 */
export async function createInsightWithCertificate(
  insightPayload: Record<string, unknown>,
  certPayload: Record<string, unknown>,
  ownerAddress: string,
  options: {
    insightExpiry?: Expiry;
    certExpiry?: Expiry;
  } = {}
): Promise<{
  insightEntityKey: string;
  certEntityKey: string;
  txHash: string;
}> {
  const client = getWalletClient();
  const owner = ownerAddress.toLowerCase();
  const title = String(insightPayload.title || "Untitled");
  const insightCreatedAt = Date.now();
  const certCreatedAt = Date.now();

  const createResult = await client.executeBatch({
    creates: [
      {
        schema: VoiceInsightSchema,
        values: buildVoiceInsightValues(insightPayload, owner, title, insightCreatedAt),
        expiration: options.insightExpiry ?? EXPIRY_ARCHIVE,
        flags: RENEWABLE_EVIDENCE_FLAGS,
      },
      {
        schema: HumanityCertificateSchema,
        values: buildHumanityCertificateValues(certPayload, undefined, owner, certCreatedAt),
        expiration: options.certExpiry ?? EXPIRY_PERMANENT,
        flags: RENEWABLE_EVIDENCE_FLAGS,
      },
    ],
  });

  const insightEntityKey = createResult.createdEntities[0];
  const certEntityKey = createResult.createdEntities[1];

  if (!insightEntityKey || !certEntityKey) {
    throw new Error("Batch creation failed: missing entity keys");
  }

  const linkedCertValues = buildHumanityCertificateValues(
    certPayload,
    insightEntityKey,
    owner,
    certCreatedAt
  );

  const ownershipResult = await client.executeBatch({
    patches: [
      {
        schema: HumanityCertificateSchema,
        entityKey: certEntityKey,
        set: {
          parentInsightId: linkedCertValues.parentInsightId,
          payload: linkedCertValues.payload,
        },
      },
    ],
    ownershipChanges: [
      { entityKey: insightEntityKey, newOwner: owner as `0x${string}` },
      { entityKey: certEntityKey, newOwner: owner as `0x${string}` },
    ],
  });

  return {
    insightEntityKey,
    certEntityKey,
    txHash: ownershipResult.txHash,
  };
}
