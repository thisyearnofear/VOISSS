import type { VoiceLicenseUseClass } from '@voisss/shared';

export function buildContributorLicenseTerms(input: {
  licenseType: 'exclusive' | 'non-exclusive';
  permittedUses: VoiceLicenseUseClass[];
  capturedAt?: number;
}): Record<string, unknown> {
  const capturedAt = input.capturedAt ?? Date.now();
  return {
    permissionModel: 'contributor_license',
    status: 'claimed',
    licenseType: input.licenseType,
    consent: {
      state: 'claimed',
      version: 'voisss-contributor-license-attestation/v1',
      capturedAt,
    },
    permittedUses: input.permittedUses,
    contributorSharePercent: 70,
    platformSharePercent: 30,
    unknownUsesRequireReview: true,
  };
}
