import { describe, expect, it } from 'vitest';
import { buildContributorLicenseTerms } from '@/lib/contributor-license';
import { buildOnchainRecordingMetadata } from '@/lib/recording-metadata';

function bytes(value: string): number {
  return new TextEncoder().encode(value).length;
}

describe('buildOnchainRecordingMetadata', () => {
  it('keeps compact contributor license terms within the VoiceRecords metadata limit', () => {
    const encoded = buildOnchainRecordingMetadata({
      description: 'Original voice recording',
      tags: ['voice', 'original'],
      licenseTerms: buildContributorLicenseTerms({
        licenseType: 'non-exclusive',
        permittedUses: ['voiceover', 'accessibility'],
        capturedAt: 1,
      }),
    });

    expect(bytes(encoded)).toBeLessThanOrEqual(2048);
    const parsed = JSON.parse(encoded);
    expect(parsed.licenseTerms.permissionModel).toBe('contributor_license');
    expect(parsed.licenseTerms.permittedUses).toEqual(['voiceover', 'accessibility']);
  });

  it('trims optional editorial/analysis data before risking a chain revert', () => {
    const encoded = buildOnchainRecordingMetadata({
      description: 'long '.repeat(500),
      tags: Array.from({ length: 40 }, (_, index) => `tag-${index}`),
      analysis: {
        provider: 'openai',
        model: 'gpt-test',
        humanityCertificate: {
          status: 'verified-human',
          badge: 'Humanity checked',
          confidence: 0.9,
          verdict: 'verbose verdict '.repeat(200),
        },
      },
      licenseTerms: buildContributorLicenseTerms({
        licenseType: 'non-exclusive',
        permittedUses: ['voiceover'],
        capturedAt: 1,
      }),
    });

    expect(bytes(encoded)).toBeLessThanOrEqual(2048);
    const parsed = JSON.parse(encoded);
    expect(parsed.licenseTerms.permissionModel).toBe('contributor_license');
  });

  it('fails explicitly when load-bearing license metadata itself cannot fit', () => {
    expect(() => buildOnchainRecordingMetadata({
      description: 'x',
      licenseTerms: {
        permissionModel: 'contributor_license',
        customRestrictions: ['x'.repeat(3000)],
      },
    })).toThrow(/metadata is too large/i);
  });
});
