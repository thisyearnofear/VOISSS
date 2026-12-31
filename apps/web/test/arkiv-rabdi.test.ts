import { describe, expect, it } from 'vitest';
import { bytes } from '@arkiv-network/sdk/schema';
import {
  buildHumanityCertificateValues,
  buildVoiceInsightValues,
  decodeJsonPayload,
  HUMANITY_CERTIFICATE_SCHEMA_NAME,
  HumanityCertificateSchema,
  truncateUtf8,
  VOICE_INSIGHT_SCHEMA_NAME,
  VoiceInsightSchema,
} from '@/lib/arkiv-schema';
import {
  ARKIV_CHAIN_ID,
  getArkivExplorerUrl,
  getArkivTxExplorerUrl,
  PROJECT_ATTRIBUTE,
} from '@/lib/arkiv-constants';

const OWNER = '0x1111111111111111111111111111111111111111';
const ENTITY_KEY = '0x' + '22'.repeat(32);

function byteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

describe('Rabdi Arkiv schemas', () => {
  it('uses Rabdi project/network metadata and explorer links', () => {
    expect(PROJECT_ATTRIBUTE).toBe('VOISSS_RABDI_EVIDENCE_V1');
    expect(ARKIV_CHAIN_ID).toBe(7794095);
    expect(getArkivExplorerUrl(ENTITY_KEY)).toBe(`https://rabdi.explorer.arkiv.network/entity/${ENTITY_KEY}`);
    expect(getArkivTxExplorerUrl('0xabc')).toBe('https://rabdi.explorer.arkiv.network/tx/0xabc');
  });

  it('declares typed, indexed query fields and non-indexed payload bytes', () => {
    expect(VoiceInsightSchema.name).toBe(VOICE_INSIGHT_SCHEMA_NAME);
    expect(VoiceInsightSchema.columns.createdAt.type).toBe('u64');
    expect(VoiceInsightSchema.columns.createdAt.isIndexed).toBe(true);
    expect(VoiceInsightSchema.columns.ownerAddress.type).toBe('addr');
    expect(VoiceInsightSchema.columns.payload.type).toBe('bytes');
    expect(VoiceInsightSchema.columns.payload.isIndexed).toBe(false);

    expect(HumanityCertificateSchema.name).toBe(HUMANITY_CERTIFICATE_SCHEMA_NAME);
    expect(HumanityCertificateSchema.columns.parentInsightId.type).toBe('key');
    expect(HumanityCertificateSchema.columns.parentInsightId.isIndexed).toBe(true);
    expect(HumanityCertificateSchema.columns.parentInsightId.isOptional).toBe(true);
    expect(HumanityCertificateSchema.columns.status.isIndexed).toBe(true);
  });

  it('truncates indexed string metadata by UTF-8 bytes without splitting characters', () => {
    const truncated = truncateUtf8('voice 🔊 '.repeat(30));
    expect(byteLength(truncated)).toBeLessThanOrEqual(128);
    expect([...truncated].length).toBeLessThan('voice 🔊 '.repeat(30).length);
    expect(truncated).not.toMatch(/[\uD800-\uDBFF]$/);
  });

  it('builds voice insight values with numeric u64 time and JSON payload bytes', () => {
    const createdAt = 1_767_000_000_000;
    const values = buildVoiceInsightValues(
      {
        transcript: 'hello world',
        summary: ['one'],
        tags: ['voice'],
      },
      OWNER,
      'Evidence title',
      createdAt,
    );

    expect(values.createdAt).toMatchObject({ type: 'u64', value: BigInt(createdAt) });
    expect(values.ownerAddress).toMatchObject({ type: 'addr' });
    const decoded = decodeJsonPayload(bytes(values.payload as Uint8Array));
    expect(decoded).toMatchObject({
      transcript: 'hello world',
      title: 'Evidence title',
      project: PROJECT_ATTRIBUTE,
      entityType: 'VoiceInsight',
      ownerAddress: OWNER,
    });
    expect(decoded.createdAt).toBe(new Date(createdAt).toISOString());
  });

  it('builds certificate values with a typed parent entity key', () => {
    const values = buildHumanityCertificateValues(
      { status: 'human-like', badge: 'strong signal', confidence: 0.9 },
      ENTITY_KEY,
      OWNER,
      1_767_000_000_000,
    );

    expect(values.parentInsightId).toMatchObject({ type: 'key', value: ENTITY_KEY });
    expect(values.status).toBe('human-like');
    const decoded = decodeJsonPayload(bytes(values.payload as Uint8Array));
    expect(decoded.parentInsightId).toBe(ENTITY_KEY);
    expect(decoded.entityType).toBe('HumanityCertificate');
  });

  it('fails explicitly when the evidence payload exceeds Rabdi bytes limits', () => {
    expect(() => buildVoiceInsightValues(
      { transcript: 'x'.repeat(129 * 1024) },
      OWNER,
      'too large',
    )).toThrow(/at most 131072 bytes/i);
  });
});
