import { z } from 'zod';

export const VOICE_LICENSE_MANIFEST_SCHEMA_ID = 'voisss.voice-license-manifest/v1';
export const VOICE_LICENSE_RECEIPT_SCHEMA_ID = 'voisss.voice-license-receipt/v1';
export const LICENSE_HASH_ALGORITHM = 'sha256';
export const LICENSE_CANONICALIZATION = 'json-canonical-v1';

export const VOICE_LICENSE_USE_CLASSES = [
  'internal_evaluation',
  'voiceover',
  'interactive_media',
  'dubbing_localization',
  'conversational_agent',
  'advertising',
  'accessibility',
  'text_to_speech_api',
  'resale_or_redistribution',
] as const;
export const VoiceLicenseUseClassSchema = z.enum(VOICE_LICENSE_USE_CLASSES);
export type VoiceLicenseUseClass = z.infer<typeof VoiceLicenseUseClassSchema>;

export const VOICE_LICENSE_PROHIBITED_USES = [
  'illegal_activity',
  'deceptive_impersonation',
  'fraud_or_scams',
  'defamation_or_harassment',
  'political_campaigning',
  'medical_legal_or_financial_advice',
  'unlicensed_commercial_use',
  'model_training_without_consent',
  'resale_or_redistribution',
] as const;
export const VoiceLicenseProhibitedUseSchema = z.enum(VOICE_LICENSE_PROHIBITED_USES);
export type VoiceLicenseProhibitedUse = z.infer<typeof VoiceLicenseProhibitedUseSchema>;

export const VOICE_LICENSE_TYPES = ['exclusive', 'non-exclusive'] as const;
export const VoiceLicenseTypeSchema = z.enum(VOICE_LICENSE_TYPES);
export type VoiceLicenseType = z.infer<typeof VoiceLicenseTypeSchema>;

export const VOICE_LICENSE_PERMISSION_MODELS = [
  'provider_terms',
  'contributor_license',
  'platform_owned',
  'unknown',
] as const;
export const VoiceLicensePermissionModelSchema = z.enum(VOICE_LICENSE_PERMISSION_MODELS);
export type VoiceLicensePermissionModel = z.infer<typeof VoiceLicensePermissionModelSchema>;

export const VOICE_LICENSE_RIGHTS_STATUSES = [
  'verified',
  'provider_terms',
  'claimed',
  'unverified',
  'revoked',
] as const;
export const VoiceLicenseRightsStatusSchema = z.enum(VOICE_LICENSE_RIGHTS_STATUSES);
export type VoiceLicenseRightsStatus = z.infer<typeof VoiceLicenseRightsStatusSchema>;

export const VOICE_LICENSE_CONSENT_STATES = [
  'verified',
  'claimed',
  'provider_terms',
  'missing',
  'not_applicable',
] as const;
export const VoiceLicenseConsentStateSchema = z.enum(VOICE_LICENSE_CONSENT_STATES);
export type VoiceLicenseConsentState = z.infer<typeof VoiceLicenseConsentStateSchema>;

export const VoiceLicenseMarkingStatusSchema = z.enum([
  'implemented',
  'provider_managed',
  'planned',
  'not_implemented',
  'unknown',
]);
export type VoiceLicenseMarkingStatus = z.infer<typeof VoiceLicenseMarkingStatusSchema>;

export const VoiceLicenseProvenanceStatusSchema = z.enum([
  'implemented',
  'partial',
  'planned',
  'not_implemented',
  'unknown',
]);
export type VoiceLicenseProvenanceStatus = z.infer<typeof VoiceLicenseProvenanceStatusSchema>;

export const VoiceLicenseStorageStatusSchema = z.enum([
  'durable',
  'ephemeral',
  'not_configured',
  'failed',
]);
export type VoiceLicenseStorageStatus = z.infer<typeof VoiceLicenseStorageStatusSchema>;

export const VoiceLicenseVoiceSourceSchema = z.enum([
  'platform_catalog',
  'provider_unverified',
  'onchain_listing',
  'contributor_clone',
  'unknown',
]);
export type VoiceLicenseVoiceSource = z.infer<typeof VoiceLicenseVoiceSourceSchema>;

export const VoiceLicenseConsentSchema = z.object({
  state: VoiceLicenseConsentStateSchema,
  reference: z.string().optional(),
  version: z.string().optional(),
  capturedAt: z.number().int().nonnegative().optional(),
  notes: z.string().optional(),
});
export type VoiceLicenseConsent = z.infer<typeof VoiceLicenseConsentSchema>;

export const VOICE_LICENSE_DURATION_TYPES = [
  'per_generation',
  'subscription',
  'perpetual',
  'custom',
  'unknown',
] as const;
export const VOICE_LICENSE_REVOCATION_EFFECTS = [
  'future_generations_only',
  'new_outputs_after_notice',
  'all_outputs_after_notice',
  'custom',
  'unknown',
] as const;

export const VoiceLicenseDurationSchema = z.object({
  type: z.enum(VOICE_LICENSE_DURATION_TYPES),
  startsAt: z.number().int().nonnegative().optional(),
  endsAt: z.number().int().nonnegative().optional(),
  notes: z.string().optional(),
});
export type VoiceLicenseDuration = z.infer<typeof VoiceLicenseDurationSchema>;

export const VoiceLicenseRevocationSchema = z.object({
  revocable: z.boolean().nullable(),
  noticePeriodDays: z.number().int().nonnegative().optional(),
  effect: z.enum(VOICE_LICENSE_REVOCATION_EFFECTS),
  notes: z.string().optional(),
});
export type VoiceLicenseRevocation = z.infer<typeof VoiceLicenseRevocationSchema>;

export const VoiceLicensePayoutSchema = z.object({
  currency: z.literal('USDC'),
  contributorSharePercent: z.number().min(0).max(100).optional(),
  platformSharePercent: z.number().min(0).max(100).optional(),
  recipientAddress: z.string().optional(),
  notes: z.string().optional(),
});
export type VoiceLicensePayout = z.infer<typeof VoiceLicensePayoutSchema>;

export const VoiceLicenseManifestSchema = z.object({
  schema: z.literal(VOICE_LICENSE_MANIFEST_SCHEMA_ID),
  version: z.literal(1),
  manifestId: z.string().min(1),
  issuedAt: z.number().int().nonnegative(),
  voice: z.object({
    id: z.string().min(1),
    contractVoiceId: z.string().optional(),
    providerVoiceId: z.string().optional(),
    displayName: z.string().optional(),
    source: VoiceLicenseVoiceSourceSchema,
    provider: z.string().optional(),
    language: z.string().optional(),
    accent: z.string().optional(),
    contributorAddress: z.string().optional(),
  }),
  rights: z.object({
    permissionModel: VoiceLicensePermissionModelSchema,
    status: VoiceLicenseRightsStatusSchema,
    licenseType: VoiceLicenseTypeSchema,
    consent: VoiceLicenseConsentSchema,
    permittedUses: z.array(VoiceLicenseUseClassSchema).default([]),
    prohibitedUses: z.array(VoiceLicenseProhibitedUseSchema).default([]),
    customRestrictions: z.array(z.string()).default([]),
    territory: z.string().default('worldwide'),
    duration: VoiceLicenseDurationSchema,
    revocation: VoiceLicenseRevocationSchema,
    payout: VoiceLicensePayoutSchema.optional(),
    termsUri: z.string().optional(),
    unknownUsesRequireReview: z.boolean().default(true),
  }),
  generation: z.object({
    backend: z.string(),
    modelIndependence: z.enum(['single_backend', 'multi_backend', 'unknown']),
    outputType: z.literal('synthetic_audio'),
    machineReadableMarking: z.object({
      required: z.boolean(),
      status: VoiceLicenseMarkingStatusSchema,
      method: z.string().optional(),
      notes: z.string().optional(),
    }),
    outputDisclosureRequired: z.boolean(),
  }),
  provenance: z.object({
    source: z.string(),
    chainId: z.number().int().optional(),
    contractAddress: z.string().optional(),
    listingTxHash: z.string().optional(),
    manifestUri: z.string().optional(),
    c2paStatus: VoiceLicenseProvenanceStatusSchema,
    hashAlgorithm: z.literal(LICENSE_HASH_ALGORITHM),
    canonicalization: z.literal(LICENSE_CANONICALIZATION),
    notes: z.string().optional(),
  }),
  disclosure: z.object({
    aiGeneratedRequired: z.boolean(),
    summary: z.string(),
  }),
  limitations: z.array(z.string()).default([]),
});
export type VoiceLicenseManifest = z.infer<typeof VoiceLicenseManifestSchema>;

export const VoiceLicenseReceiptSchema = z.object({
  schema: z.literal(VOICE_LICENSE_RECEIPT_SCHEMA_ID),
  version: z.literal(1),
  receiptId: z.string().min(1),
  issuedAt: z.number().int().nonnegative(),
  voice: z.object({
    id: z.string().min(1),
    requestedVoiceId: z.string().optional(),
    contractVoiceId: z.string().optional(),
    providerVoiceId: z.string().optional(),
    displayName: z.string().optional(),
    source: VoiceLicenseVoiceSourceSchema,
    contributorAddress: z.string().optional(),
  }),
  license: z.object({
    manifestHash: z.string().regex(/^[a-f0-9]{64}$/),
    manifestUri: z.string().optional(),
    manifest: VoiceLicenseManifestSchema,
    permissionModel: VoiceLicensePermissionModelSchema,
    rightsStatus: VoiceLicenseRightsStatusSchema,
    licenseType: VoiceLicenseTypeSchema,
    consentState: VoiceLicenseConsentStateSchema,
    permittedUses: z.array(VoiceLicenseUseClassSchema).default([]),
    prohibitedUses: z.array(VoiceLicenseProhibitedUseSchema).default([]),
  }),
  licensee: z.object({
    address: z.string().optional(),
    agentId: z.string().optional(),
  }),
  usage: z.object({
    service: z.literal('voice_generation'),
    characterCount: z.number().int().nonnegative(),
    recordingId: z.string().min(1),
    model: z.string().optional(),
    generatedAt: z.number().int().nonnegative(),
    output: z.object({
      audioUrl: z.string(),
      audioSha256: z.string().regex(/^[a-f0-9]{64}$/),
      ipfsHash: z.string().optional(),
      legacyContentHash: z.string().optional(),
      isTemporary: z.boolean().optional(),
    }),
  }),
  payment: z.object({
    method: z.string(),
    currency: z.literal('USDC'),
    costUnits: z.string().regex(/^\d+$/),
    chainId: z.union([z.string(), z.number()]).optional(),
    txHash: z.string().optional(),
    payer: z.string().optional(),
    payee: z.string().optional(),
    /** x402 authorization nonce when present; lets a payer recover a settled receipt after a lost response. */
    paymentNonce: z.string().min(1).max(160).optional(),
  }),
  provenance: z.object({
    hashAlgorithm: z.literal(LICENSE_HASH_ALGORITHM),
    canonicalization: z.literal(LICENSE_CANONICALIZATION),
    receiptHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
    receiptUri: z.string().optional(),
    storage: z.object({
      status: VoiceLicenseStorageStatusSchema,
      backend: z.enum(['d1', 'postgres', 'memory', 'none']).optional(),
      error: z.string().optional(),
    }),
  }),
  limitations: z.array(z.string()).default([]),
});
export type VoiceLicenseReceipt = z.infer<typeof VoiceLicenseReceiptSchema>;

export function canonicalizeLicenseValue(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(canonicalizeLicenseValue);
  if (value && typeof value === 'object') {
    const input = value as Record<string, unknown>;
    const output: Record<string, unknown> = {};
    for (const key of Object.keys(input).sort()) {
      const item = input[key];
      if (item === undefined) continue;
      output[key] = canonicalizeLicenseValue(item);
    }
    return output;
  }
  return value;
}

export function canonicalLicenseJson(value: unknown): string {
  return JSON.stringify(canonicalizeLicenseValue(value));
}

export async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto SHA-256 is not available in this runtime');
  }
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  const digest = await subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashLicenseObject(value: unknown): Promise<string> {
  return sha256Hex(canonicalLicenseJson(value));
}

export function licenseManifestHashPayload(manifest: VoiceLicenseManifest): unknown {
  const copy = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
  delete copy.issuedAt;
  const provenance = copy.provenance as Record<string, unknown> | undefined;
  if (provenance) {
    delete provenance.manifestUri;
  }
  return copy;
}

export async function computeVoiceLicenseManifestHash(manifest: VoiceLicenseManifest): Promise<string> {
  return hashLicenseObject(licenseManifestHashPayload(manifest));
}

export function licenseReceiptHashPayload(receipt: VoiceLicenseReceipt): unknown {
  const copy = JSON.parse(JSON.stringify(receipt)) as Record<string, unknown>;
  const license = copy.license as Record<string, unknown> | undefined;
  if (license) {
    delete license.manifest;
    delete license.manifestUri;
  }
  const provenance = copy.provenance as Record<string, unknown> | undefined;
  if (provenance) {
    delete provenance.receiptHash;
    delete provenance.receiptUri;
    delete provenance.storage;
  }
  return copy;
}

export async function computeVoiceLicenseReceiptHash(receipt: VoiceLicenseReceipt): Promise<string> {
  return hashLicenseObject(licenseReceiptHashPayload(receipt));
}

export function finalizeVoiceLicenseReceiptStorage(
  receipt: VoiceLicenseReceipt,
  storage: {
    status: VoiceLicenseStorageStatus;
    backend?: 'd1' | 'postgres' | 'memory' | 'none';
    error?: string;
  },
  receiptUri?: string
): VoiceLicenseReceipt {
  return VoiceLicenseReceiptSchema.parse({
    ...receipt,
    provenance: {
      ...receipt.provenance,
      ...(receiptUri && { receiptUri }),
      storage,
    },
  });
}
