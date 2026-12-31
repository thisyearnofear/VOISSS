/**
 * Rabdi schema definitions and pure payload helpers for the VOISSS evidence layer.
 * Writes use typed Arkiv attributes; the JSON analysis artifact is carried in the
 * non-indexed `payload` bytes column so large evidence content is not indexed.
 */

import {
  addr,
  bytes,
  defineSchema,
  key as arkivKey,
  str,
  u64,
  type ArkivValue,
  type CreateEntityValues,
} from "@arkiv-network/sdk/schema";
import { hexToString, type Hex } from "viem";
import { PROJECT_ATTRIBUTE } from "./arkiv-constants";

export const VOICE_INSIGHT_SCHEMA_NAME = "voisss.voiceInsight.v1";
export const HUMANITY_CERTIFICATE_SCHEMA_NAME = "voisss.humanityCertificate.v1";

export const VoiceInsightSchema = defineSchema(VOICE_INSIGHT_SCHEMA_NAME, {
  project: str().indexed(),
  entityType: str().indexed(),
  ownerAddress: addr().indexed(),
  title: str(),
  createdAt: u64().indexed(),
  payload: bytes(),
});

export const HumanityCertificateSchema = defineSchema(HUMANITY_CERTIFICATE_SCHEMA_NAME, {
  project: str().indexed(),
  entityType: str().indexed(),
  ownerAddress: addr().indexed(),
  title: str(),
  createdAt: u64().indexed(),
  parentInsightId: arkivKey().indexed().optional(),
  status: str().indexed(),
  badge: str(),
  payload: bytes(),
});

const MAX_STRING_BYTES = 128;
const MAX_PAYLOAD_BYTES = 128 * 1024;

export function truncateUtf8(input: string, maxBytes = MAX_STRING_BYTES): string {
  const encoder = new TextEncoder();
  let output = "";
  let byteLength = 0;
  for (const char of input) {
    const charBytes = encoder.encode(char).byteLength;
    if (byteLength + charBytes > maxBytes) break;
    output += char;
    byteLength += charBytes;
  }
  return output;
}

export function encodeJsonPayload(payload: Record<string, unknown>): Uint8Array {
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  if (encoded.byteLength > MAX_PAYLOAD_BYTES) {
    throw new Error(
      `Arkiv evidence payload is ${encoded.byteLength} bytes; Rabdi allows at most ${MAX_PAYLOAD_BYTES} bytes per entity payload. Store large audio/transcripts off-chain and archive a reference instead.`
    );
  }
  return encoded;
}

export function decodeJsonPayload(value: ArkivValue | undefined): Record<string, unknown> {
  if (!value || value.type !== "bytes") return {};
  try {
    const parsed: unknown = JSON.parse(hexToString(value.value));
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Malformed or non-JSON payloads are treated as absent by the evidence explorer.
  }
  return {};
}

export function arkivValueToPrimitive(value: ArkivValue): string | number {
  if (typeof value.value === "bigint") {
    return value.value <= BigInt(Number.MAX_SAFE_INTEGER)
      ? Number(value.value)
      : value.value.toString();
  }
  if (typeof value.value === "boolean") return String(value.value);
  return value.value;
}

type VoiceInsightValues = CreateEntityValues<typeof VoiceInsightSchema>;
type HumanityCertificateValues = CreateEntityValues<typeof HumanityCertificateSchema>;

export function buildVoiceInsightValues(
  payload: Record<string, unknown>,
  ownerAddress: string,
  titleInput: string,
  createdAtMs = Date.now()
): VoiceInsightValues {
  const title = truncateUtf8(titleInput.slice(0, 100));
  return {
    project: PROJECT_ATTRIBUTE,
    entityType: "VoiceInsight",
    ownerAddress: addr(ownerAddress),
    title,
    createdAt: u64(createdAtMs),
    payload: encodeJsonPayload({
      ...payload,
      title,
      project: PROJECT_ATTRIBUTE,
      entityType: "VoiceInsight",
      ownerAddress: ownerAddress.toLowerCase(),
      createdAt: new Date(createdAtMs).toISOString(),
    }),
  };
}

export function buildHumanityCertificateValues(
  payload: Record<string, unknown>,
  parentInsightId: string | undefined,
  ownerAddress: string,
  createdAtMs = Date.now()
): HumanityCertificateValues {
  const status = truncateUtf8(String(payload.status || "uncertain"));
  const badge = truncateUtf8(String(payload.badge || "").slice(0, 100));
  return {
    project: PROJECT_ATTRIBUTE,
    entityType: "HumanityCertificate",
    ownerAddress: addr(ownerAddress),
    title: "",
    createdAt: u64(createdAtMs),
    parentInsightId: parentInsightId ? arkivKey(parentInsightId as Hex) : undefined,
    status,
    badge,
    payload: encodeJsonPayload({
      ...payload,
      project: PROJECT_ATTRIBUTE,
      entityType: "HumanityCertificate",
      parentInsightId,
      ownerAddress: ownerAddress.toLowerCase(),
      createdAt: new Date(createdAtMs).toISOString(),
    }),
  };
}
