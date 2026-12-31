import { describe, expect, it } from 'vitest';
import type { MarketplaceVoice } from '@/lib/marketplace-indexer';
import { buildContributorLicenseTerms } from '@/lib/contributor-license';
import {
  buildVoiceLicenseManifest,
  buildVoiceLicenseManifestBundle,
  createVoiceLicenseReceipt,
  finalizeVoiceLicenseReceiptStorage,
  unresolvedProviderVoiceContext,
  voiceContextFromMarketplaceVoice,
} from '@/lib/voice-license';
import { computeVoiceLicenseReceiptHash, hashLicenseObject } from '@voisss/shared';

function makeVoice(overrides: Partial<MarketplaceVoice> = {}): MarketplaceVoice {
  return {
    id: 'voice_1',
    contractVoiceId: '1',
    contributorAddress: '0x1234567890abcdef1234567890abcdef12345678',
    price: '1000000',
    licenseType: 'non-exclusive',
    voiceProfile: { language: 'en-US', accent: 'neutral' },
    metadata: { title: 'Test Voice' },
    stats: { views: 0, purchases: 0, usageCount: 0 },
    status: 'approved',
    trust: {
      badge: 'Onchain Provenance',
      status: 'provenance',
      source: 'rpc',
      details: 'details',
    },
    provenance: {
      source: 'rpc',
      contractAddress: '0x0000000000000000000000000000000000000001',
      listingTxHash: '0xabc',
    },
    ...overrides,
  };
}

const audioHash = 'a'.repeat(64);

describe('voice license manifests', () => {
  it('marks platform catalog voices as provider-terms inventory without inventing contributor rights', () => {
    const voice = makeVoice({
      id: 'platform_test',
      contractVoiceId: 'provider-voice-1',
      contributorAddress: '0x0000000000000000000000000000000000000000',
      source: 'platform',
      provenance: { source: 'catalog' },
    });
    const manifest = buildVoiceLicenseManifest(voiceContextFromMarketplaceVoice(voice), { issuedAt: 1 });

    expect(manifest.voice.source).toBe('platform_catalog');
    expect(manifest.rights.permissionModel).toBe('provider_terms');
    expect(manifest.rights.status).toBe('provider_terms');
    expect(manifest.rights.consent.state).toBe('provider_terms');
    expect(manifest.rights.permittedUses).toEqual([]);
    expect(manifest.rights.unknownUsesRequireReview).toBe(true);
    expect(manifest.limitations.join(' ')).toContain('provider catalog voice');
  });

  it('marks on-chain listings as contributor-claimed and exposes default payout intent without treating it as verified consent', () => {
    const manifest = buildVoiceLicenseManifest(voiceContextFromMarketplaceVoice(makeVoice()), { issuedAt: 1 });

    expect(manifest.voice.source).toBe('onchain_listing');
    expect(manifest.rights.permissionModel).toBe('contributor_license');
    expect(manifest.rights.status).toBe('claimed');
    expect(manifest.rights.consent.state).toBe('claimed');
    expect(manifest.rights.payout?.contributorSharePercent).toBe(70);
    expect(manifest.rights.payout?.platformSharePercent).toBe(30);
    expect(manifest.rights.duration.type).toBe('unknown');
    expect(manifest.rights.revocation.revocable).toBeNull();
    expect(manifest.limitations.join(' ')).toContain('does not yet carry a complete signed license-scope artifact');
  });

  it('honors validated licenseTerms metadata for machine-readable use scope', () => {
    const voice = makeVoice({
      licenseTerms: {
        permittedUses: ['voiceover', 'interactive_media'],
        customRestrictions: ['no political ads'],
        termsUri: 'ipfs://license-terms',
        durationType: 'perpetual',
        revocable: true,
        revocationEffect: 'future_generations_only',
        consent: {
          state: 'verified',
          reference: 'ipfs://consent-record',
          version: '2026-12-30',
        },
      },
    });
    const manifest = buildVoiceLicenseManifest(voiceContextFromMarketplaceVoice(voice), { issuedAt: 1 });

    expect(manifest.rights.consent.state).toBe('verified');
    expect(manifest.rights.consent.reference).toBe('ipfs://consent-record');
    expect(manifest.rights.permittedUses).toEqual(['voiceover', 'interactive_media']);
    expect(manifest.rights.customRestrictions).toEqual(['no political ads']);
    expect(manifest.rights.termsUri).toBe('ipfs://license-terms');
    expect(manifest.rights.duration.type).toBe('perpetual');
    expect(manifest.rights.revocation.revocable).toBe(true);
    expect(manifest.rights.revocation.effect).toBe('future_generations_only');
  });


  it('applies the recording-studio contributor license attestation without schema fallback', () => {
    const licenseTerms = buildContributorLicenseTerms({
      licenseType: 'non-exclusive',
      permittedUses: ['voiceover', 'accessibility'],
      capturedAt: 123,
    });
    const voice = makeVoice({ licenseTerms });
    const manifest = buildVoiceLicenseManifest(voiceContextFromMarketplaceVoice(voice), { issuedAt: 1 });

    expect(manifest.rights.permissionModel).toBe('contributor_license');
    expect(manifest.rights.consent.state).toBe('claimed');
    expect(manifest.rights.consent.version).toBe('voisss-contributor-license-attestation/v1');
    expect(manifest.rights.permittedUses).toEqual(['voiceover', 'accessibility']);
    expect(manifest.rights.payout?.contributorSharePercent).toBe(70);
    expect(manifest.rights.duration.type).toBe('unknown');
    expect(manifest.rights.revocation.revocable).toBeNull();
    expect(manifest.limitations.join(' ')).not.toContain('did not validate against the v1 schema');
  });

  it('keeps manifest hashes stable across issuance time and retrieval URI changes', async () => {
    const context = unresolvedProviderVoiceContext('voice-abc');
    const first = await buildVoiceLicenseManifestBundle(context, {
      issuedAt: 100,
      manifestUri: 'http://localhost/api/licenses/manifest?voiceId=voice-abc',
    });
    const second = await buildVoiceLicenseManifestBundle(context, {
      issuedAt: 200,
      manifestUri: 'https://voisss.famile.xyz/api/licenses/manifest?voiceId=voice-abc',
    });

    expect(first.manifestHash).toBe(second.manifestHash);
  });
});

describe('license canonical hashing', () => {
  it('uses deterministic key ordering with a fixed sha256 vector', async () => {
    await expect(hashLicenseObject({ b: 1, a: { d: 2, c: 3 } })).resolves.toBe(
      '78d48859c3252943aab7306f76c80f3f07783582e05ab8f944ce0696f2dbfc67'
    );
  });
});

describe('voice license receipts', () => {
  it('creates a schema-valid receipt with a stable hash independent of storage metadata', async () => {
    const context = unresolvedProviderVoiceContext('voice-abc');
    const { manifest, manifestHash } = await buildVoiceLicenseManifestBundle(context, { issuedAt: 1 });
    const receipt = await createVoiceLicenseReceipt({
      context,
      manifest,
      manifestHash,
      licenseeAddress: '0x1234567890abcdef1234567890abcdef12345678',
      agentId: 'agent-1',
      characterCount: 12,
      recordingId: 'voc_test',
      model: 'eleven_multilingual_v2',
      output: {
        audioUrl: 'https://example.com/audio.mp3',
        audioSha256: audioHash,
      },
      payment: {
        method: 'x402',
        costUnits: '12',
        paymentNonce: '0xabc123',
      },
    });

    expect(receipt.receiptId).toMatch(/^licrcpt_/);
    expect(receipt.license.manifestHash).toBe(manifestHash);
    expect(receipt.usage.output.audioSha256).toBe(audioHash);
    expect(receipt.provenance.receiptHash).toMatch(/^[a-f0-9]{64}$/);
    expect(receipt.payment.paymentNonce).toBe('0xabc123');

    const differentManifestUri = JSON.parse(JSON.stringify(receipt)) as typeof receipt;
    differentManifestUri.license.manifestUri = 'https://example.com/elsewhere';
    differentManifestUri.license.manifest.provenance.manifestUri = 'https://example.com/elsewhere';
    await expect(computeVoiceLicenseReceiptHash(differentManifestUri)).resolves.toBe(receipt.provenance.receiptHash);

    const finalized = finalizeVoiceLicenseReceiptStorage(receipt, {
      status: 'durable',
      backend: 'd1',
    }, 'https://example.com/api/licenses/receipts?receiptId=x');

    expect(finalized.provenance.storage.status).toBe('durable');
    expect(finalized.provenance.receiptHash).toBe(receipt.provenance.receiptHash);
    expect(await computeVoiceLicenseReceiptHash(finalized)).toBe(receipt.provenance.receiptHash);
  });
});
