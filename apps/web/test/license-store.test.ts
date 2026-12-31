import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearMemoryLicenseReceipts,
  getLicenseReceipt,
  listLicenseReceipts,
  saveLicenseReceipt,
} from '@/lib/license-store';
import {
  buildVoiceLicenseManifestBundle,
  createVoiceLicenseReceipt,
  unresolvedProviderVoiceContext,
} from '@/lib/voice-license';

async function makeReceipt(id = 'voc_store_test', paymentNonce?: string) {
  const context = unresolvedProviderVoiceContext('voice-store-test');
  const { manifest, manifestHash } = await buildVoiceLicenseManifestBundle(context, { issuedAt: 1 });
  return createVoiceLicenseReceipt({
    context,
    manifest,
    manifestHash,
    requestedVoiceId: 'voice-store-test',
    licenseeAddress: '0x1234567890abcdef1234567890abcdef12345678',
    agentId: 'agent-store-test',
    characterCount: 10,
    recordingId: id,
    output: {
      audioUrl: 'https://example.com/audio.mp3',
      audioSha256: 'b'.repeat(64),
    },
    payment: {
      method: 'x402',
      costUnits: '10',
      ...(paymentNonce && { paymentNonce }),
    },
  });
}

describe('license receipt store memory fallback', () => {
  beforeEach(() => {
    delete process.env.DATABASE_URL;
    clearMemoryLicenseReceipts();
  });

  it('stores and retrieves receipts with explicit ephemeral status when no durable backend is configured', async () => {
    const receipt = await makeReceipt();
    const receiptUri = `https://example.com/api/licenses/receipts?receiptId=${receipt.receiptId}`;
    const storage = await saveLicenseReceipt(receipt, receiptUri);

    expect(storage.backend).toBe('memory');
    expect(['ephemeral', 'failed']).toContain(storage.status);

    const retrieved = await getLicenseReceipt(receipt.receiptId);
    expect(retrieved?.receiptId).toBe(receipt.receiptId);
    expect(retrieved?.provenance.receiptUri).toBe(receiptUri);
    expect(retrieved?.provenance.storage.backend).toBe('memory');
  });

  it('lists memory receipts by licensee and voice in reverse issue order', async () => {
    const first = await makeReceipt('voc_store_first');
    const second = await makeReceipt('voc_store_second');
    second.issuedAt = first.issuedAt + 1;
    await saveLicenseReceipt(first);
    await saveLicenseReceipt(second);

    const receipts = await listLicenseReceipts({
      licenseeAddress: '0x1234567890ABCDEF1234567890abcdef12345678',
      voiceId: 'voice-store-test',
      limit: 10,
    });

    expect(receipts.map((receipt) => receipt.usage.recordingId)).toEqual([
      'voc_store_second',
      'voc_store_first',
    ]);
  });

  it('recovers memory receipts by x402 payment nonce case-insensitively', async () => {
    const receipt = await makeReceipt('voc_store_nonce', '0xABC123');
    await saveLicenseReceipt(receipt);

    const receipts = await listLicenseReceipts({ paymentNonce: '0xabc123' });

    expect(receipts).toHaveLength(1);
    expect(receipts[0]?.usage.recordingId).toBe('voc_store_nonce');
    expect(receipts[0]?.payment.paymentNonce).toBe('0xABC123');
  });

});
