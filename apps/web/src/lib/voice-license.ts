import { z } from 'zod';
import {
  VOICE_LICENSE_CONSENT_STATES,
  VOICE_LICENSE_DURATION_TYPES,
  VOICE_LICENSE_PERMISSION_MODELS,
  VOICE_LICENSE_PROHIBITED_USES,
  VOICE_LICENSE_REVOCATION_EFFECTS,
  VOICE_LICENSE_RIGHTS_STATUSES,
  VOICE_LICENSE_TYPES,
  VOICE_LICENSE_USE_CLASSES,
  VoiceLicenseManifestSchema,
  VoiceLicenseReceiptSchema,
  computeVoiceLicenseManifestHash,
  computeVoiceLicenseReceiptHash,
  type VoiceLicenseManifest,
  type VoiceLicenseProhibitedUse,
  type VoiceLicenseReceipt,
  type VoiceLicenseVoiceSource,
} from '@voisss/shared';
import type { MarketplaceVoice } from '@/lib/marketplace-indexer';
import { getMarketplaceListings, getPlatformVoices } from '@/lib/marketplace-indexer';

export interface VoiceLicenseContext {
  id: string;
  contractVoiceId?: string;
  providerVoiceId?: string;
  displayName?: string;
  source: VoiceLicenseVoiceSource;
  provider?: string;
  language?: string;
  accent?: string;
  contributorAddress?: string;
  licenseType?: 'exclusive' | 'non-exclusive';
  provenance?: {
    source?: string;
    chainId?: number;
    contractAddress?: string;
    listingTxHash?: string;
  };
  licenseTerms?: Record<string, unknown>;
}

const LicenseTermsOverrideSchema = z.object({
  permissionModel: z.enum(VOICE_LICENSE_PERMISSION_MODELS).optional(),
  status: z.enum(VOICE_LICENSE_RIGHTS_STATUSES).optional(),
  licenseType: z.enum(VOICE_LICENSE_TYPES).optional(),
  consent: z.object({
    state: z.enum(VOICE_LICENSE_CONSENT_STATES).optional(),
    reference: z.string().optional(),
    version: z.string().optional(),
    capturedAt: z.number().int().nonnegative().optional(),
    notes: z.string().optional(),
  }).optional(),
  permittedUses: z.array(z.enum(VOICE_LICENSE_USE_CLASSES)).optional(),
  prohibitedUses: z.array(z.enum(VOICE_LICENSE_PROHIBITED_USES)).optional(),
  customRestrictions: z.array(z.string()).optional(),
  territory: z.string().optional(),
  termsUri: z.string().optional(),
  contributorSharePercent: z.number().min(0).max(100).optional(),
  platformSharePercent: z.number().min(0).max(100).optional(),
  unknownUsesRequireReview: z.boolean().optional(),
  durationType: z.enum(VOICE_LICENSE_DURATION_TYPES).optional(),
  durationNotes: z.string().optional(),
  revocable: z.boolean().nullable().optional(),
  revocationEffect: z.enum(VOICE_LICENSE_REVOCATION_EFFECTS).optional(),
  revocationNotes: z.string().optional(),
  notes: z.string().optional(),
});

const BASELINE_PROHIBITED_USES: VoiceLicenseProhibitedUse[] = [
  'illegal_activity',
  'deceptive_impersonation',
  'fraud_or_scams',
  'defamation_or_harassment',
  'model_training_without_consent',
  'unlicensed_commercial_use',
];

function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

function marketplaceChainId(): number {
  const parsed = Number(process.env.NEXT_PUBLIC_BASE_CHAIN_ID || 8453);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 8453;
}

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

function meaningfulAddress(address?: string): string | undefined {
  return address && address.toLowerCase() !== ZERO_ADDRESS ? address : undefined;
}

export function voiceContextFromMarketplaceVoice(voice: MarketplaceVoice): VoiceLicenseContext {
  return {
    id: voice.id,
    contractVoiceId: voice.contractVoiceId,
    providerVoiceId: voice.source === 'platform' ? voice.contractVoiceId : undefined,
    displayName: voice.metadata?.title,
    source: voice.source === 'platform' ? 'platform_catalog' : 'onchain_listing',
    provider: voice.source === 'platform' ? 'elevenlabs' : undefined,
    language: voice.voiceProfile?.language,
    accent: voice.voiceProfile?.accent,
    contributorAddress: meaningfulAddress(voice.contributorAddress),
    licenseType: voice.licenseType,
    provenance: {
      source: voice.provenance.source,
      ...(voice.provenance.contractAddress && { chainId: marketplaceChainId() }),
      contractAddress: voice.provenance.contractAddress,
      listingTxHash: voice.provenance.listingTxHash,
    },
    licenseTerms: voice.licenseTerms,
  };
}

export function unresolvedProviderVoiceContext(voiceId: string): VoiceLicenseContext {
  return {
    id: `provider_${voiceId}`,
    contractVoiceId: voiceId,
    providerVoiceId: voiceId,
    displayName: voiceId,
    source: 'provider_unverified',
    provider: 'elevenlabs',
    licenseType: 'non-exclusive',
    provenance: { source: 'provider_api' },
  };
}

function permissionDefault(source: VoiceLicenseVoiceSource) {
  if (source === 'platform_catalog' || source === 'provider_unverified') return 'provider_terms' as const;
  if (source === 'onchain_listing' || source === 'contributor_clone') return 'contributor_license' as const;
  return 'unknown' as const;
}

function statusDefault(source: VoiceLicenseVoiceSource) {
  if (source === 'platform_catalog') return 'provider_terms' as const;
  if (source === 'onchain_listing' || source === 'contributor_clone') return 'claimed' as const;
  return 'unverified' as const;
}

function consentDefault(source: VoiceLicenseVoiceSource) {
  if (source === 'platform_catalog') return 'provider_terms' as const;
  if (source === 'onchain_listing' || source === 'contributor_clone') return 'claimed' as const;
  return 'missing' as const;
}

function buildLimitations(
  source: VoiceLicenseVoiceSource,
  permissionModel: string,
  status: string,
  overrideNotes?: string
): string[] {
  const limitations: string[] = [
    'This manifest is machine-readable licensing and provenance metadata, not legal advice or proof of ownership by itself.',
  ];

  if (source === 'platform_catalog') {
    limitations.push(
      'This is a provider catalog voice. VOISSS has not independently verified the provider license, contributor consent chain, or contributor payout terms; review the provider terms before commercial use.'
    );
  }

  if (source === 'provider_unverified') {
    limitations.push(
      'This voice could not be resolved to a VOISSS catalog entry, so its consent chain and permitted-use scope are unverified.'
    );
  }

  if (source === 'onchain_listing') {
    limitations.push(
      'The on-chain listing establishes marketplace provenance, but the current listing does not yet carry a complete signed license-scope artifact unless licenseTerms are present in its metadata.'
    );
  }

  if (permissionModel === 'provider_terms') {
    limitations.push(
      'Provider terms, not a VOISSS contributor license, govern the underlying voice inventory until contributor-specific terms are attached.'
    );
  }

  if (status === 'unverified' || status === 'claimed') {
    limitations.push(
      'Rights status is not yet acquisition-grade verified consent; treat unlisted use cases as requiring review.'
    );
  }

  if (overrideNotes) limitations.push(overrideNotes);
  return unique(limitations);
}

export function buildVoiceLicenseManifest(
  context: VoiceLicenseContext,
  options: {
    manifestUri?: string;
    issuedAt?: number;
  } = {}
): VoiceLicenseManifest {
  const overrideResult = LicenseTermsOverrideSchema.safeParse(context.licenseTerms || {});
  const override = overrideResult.success ? overrideResult.data : {};

  const permissionModel = override.permissionModel || permissionDefault(context.source);
  const status = override.status || statusDefault(context.source);
  const consentState = override.consent?.state || consentDefault(context.source);
  const licenseType = override.licenseType || context.licenseType || 'non-exclusive';
  const contributorLicensed = permissionModel === 'contributor_license';

  const prohibitedUses = unique([
    ...BASELINE_PROHIBITED_USES,
    ...(override.prohibitedUses || []),
  ]);

  const limitations = buildLimitations(
    context.source,
    permissionModel,
    status,
    override.notes
  );

  if (overrideResult.success === false && context.licenseTerms) {
    limitations.push('licenseTerms metadata was present but did not validate against the v1 schema; it was ignored.');
  }

  if (override.consent?.version === 'voisss-contributor-license-attestation/v1') {
    limitations.push(
      'The contributor affirmed ownership/control and consent in the recording studio. This is contributor-asserted evidence recorded in listing metadata, not independent identity or legal verification.'
    );
  }

  return VoiceLicenseManifestSchema.parse({
    schema: 'voisss.voice-license-manifest/v1',
    version: 1,
    manifestId: `voice-license-v1:${context.id}`,
    issuedAt: options.issuedAt ?? Date.now(),
    voice: {
      id: context.id,
      ...(context.contractVoiceId && { contractVoiceId: context.contractVoiceId }),
      ...(context.providerVoiceId && { providerVoiceId: context.providerVoiceId }),
      ...(context.displayName && { displayName: context.displayName }),
      source: context.source,
      ...(context.provider && { provider: context.provider }),
      ...(context.language && { language: context.language }),
      ...(context.accent && { accent: context.accent }),
      ...(context.contributorAddress && { contributorAddress: context.contributorAddress }),
    },
    rights: {
      permissionModel,
      status,
      licenseType,
      consent: {
        state: consentState,
        ...(override.consent?.reference && { reference: override.consent.reference }),
        ...(override.consent?.version && { version: override.consent.version }),
        ...(override.consent?.capturedAt && { capturedAt: override.consent.capturedAt }),
        ...(override.consent?.notes && { notes: override.consent.notes }),
      },
      permittedUses: override.permittedUses || [],
      prohibitedUses,
      customRestrictions: override.customRestrictions || [],
      territory: override.territory || 'worldwide',
      duration: {
        type: override.durationType || 'unknown',
        notes: override.durationNotes || (contributorLicensed
          ? 'The current on-chain marketplace record does not encode a legal duration; explicit contributor license terms are required before relying on duration.'
          : 'Duration is not machine-verified for this voice inventory.'),
      },
      revocation: {
        revocable: override.revocable ?? null,
        effect: override.revocationEffect || 'unknown',
        notes: override.revocationNotes || 'Revocability is not machine-verified. The on-chain marketplace contract records active licenses but does not itself define legal termination rights; explicit contributor/provider terms are required.',
      },
      ...(contributorLicensed && {
        payout: {
          currency: 'USDC' as const,
          contributorSharePercent: override.contributorSharePercent ?? 70,
          platformSharePercent: override.platformSharePercent ?? 30,
          ...(context.contributorAddress && { recipientAddress: context.contributorAddress }),
          notes: 'Marketplace license-purchase split enforced by VoiceLicenseMarket; this is not a per-generation royalty. Verify contributor agreement terms before diligence use.',
        },
      }),
      ...(override.termsUri && { termsUri: override.termsUri }),
      unknownUsesRequireReview: override.unknownUsesRequireReview ?? true,
    },
    generation: {
      backend: context.provider || 'unknown',
      modelIndependence: 'single_backend',
      outputType: 'synthetic_audio',
      machineReadableMarking: {
        required: true,
        status: 'unknown',
        notes: 'VOISSS does not yet attach its own machine-readable synthetic-audio mark; provider-level marking, if any, is not currently verified.',
      },
      outputDisclosureRequired: true,
    },
    provenance: {
      source: context.provenance?.source || 'unknown',
      ...(context.provenance?.chainId && { chainId: context.provenance.chainId }),
      ...(context.provenance?.contractAddress && { contractAddress: context.provenance.contractAddress }),
      ...(context.provenance?.listingTxHash && { listingTxHash: context.provenance.listingTxHash }),
      ...(options.manifestUri && { manifestUri: options.manifestUri }),
      c2paStatus: 'not_implemented',
      hashAlgorithm: 'sha256',
      canonicalization: 'json-canonical-v1',
    },
    disclosure: {
      aiGeneratedRequired: true,
      summary: 'Output generated through this API is synthetic audio and should be disclosed as AI-generated or AI-manipulated where applicable.',
    },
    limitations: unique(limitations),
  });
}

export async function buildVoiceLicenseManifestBundle(
  context: VoiceLicenseContext,
  options: {
    manifestUri?: string;
    issuedAt?: number;
  } = {}
): Promise<{ manifest: VoiceLicenseManifest; manifestHash: string }> {
  const manifest = buildVoiceLicenseManifest(context, options);
  const manifestHash = await computeVoiceLicenseManifestHash(manifest);
  return { manifest, manifestHash };
}

function findVoiceByIdentifier(voices: MarketplaceVoice[], voiceId: string): MarketplaceVoice | undefined {
  return voices.find(
    (candidate) => candidate.contractVoiceId === voiceId || candidate.id === voiceId
  );
}

function looksLikeContractVoiceId(voiceId: string): boolean {
  return /^\d+$/.test(voiceId) || /^voice_\d+$/.test(voiceId);
}

export async function resolveVoiceLicenseContext(
  voiceId: string,
  origin?: string
): Promise<VoiceLicenseContext> {
  try {
    if (!looksLikeContractVoiceId(voiceId)) {
      const platformVoices = await getPlatformVoices(origin);
      const platformVoice = findVoiceByIdentifier(platformVoices, voiceId);
      if (platformVoice) return voiceContextFromMarketplaceVoice(platformVoice);
      return unresolvedProviderVoiceContext(voiceId);
    }

    const chainVoices = await getMarketplaceListings({});
    const chainVoice = findVoiceByIdentifier(chainVoices, voiceId);
    if (chainVoice) return voiceContextFromMarketplaceVoice(chainVoice);

    const platformVoices = await getPlatformVoices(origin);
    const platformVoice = findVoiceByIdentifier(platformVoices, voiceId);
    if (platformVoice) return voiceContextFromMarketplaceVoice(platformVoice);
  } catch (error) {
    console.warn('[voice-license] voice resolution failed:', error);
  }
  return unresolvedProviderVoiceContext(voiceId);
}

export async function createVoiceLicenseReceipt(input: {
  context: VoiceLicenseContext;
  manifest: VoiceLicenseManifest;
  manifestHash: string;
  manifestUri?: string;
  receiptId?: string;
  issuedAt?: number;
  requestedVoiceId?: string;
  licenseeAddress?: string;
  agentId?: string;
  characterCount: number;
  recordingId: string;
  model?: string;
  output: {
    audioUrl: string;
    audioSha256: string;
    ipfsHash?: string;
    legacyContentHash?: string;
    isTemporary?: boolean;
  };
  payment: {
    method: string;
    costUnits: string;
    chainId?: string | number;
    txHash?: string;
    payer?: string;
    payee?: string;
    paymentNonce?: string;
  };
}): Promise<VoiceLicenseReceipt> {
  const issuedAt = input.issuedAt ?? Date.now();
  const receiptId = input.receiptId || `licrcpt_${issuedAt}_${input.recordingId.replace(/^voc_/, '')}`;

  const draft = VoiceLicenseReceiptSchema.parse({
    schema: 'voisss.voice-license-receipt/v1',
    version: 1,
    receiptId,
    issuedAt,
    voice: {
      id: input.context.id,
      ...(input.requestedVoiceId && { requestedVoiceId: input.requestedVoiceId }),
      ...(input.context.contractVoiceId && { contractVoiceId: input.context.contractVoiceId }),
      ...(input.context.providerVoiceId && { providerVoiceId: input.context.providerVoiceId }),
      ...(input.context.displayName && { displayName: input.context.displayName }),
      source: input.context.source,
      ...(input.context.contributorAddress && { contributorAddress: input.context.contributorAddress }),
    },
    license: {
      manifestHash: input.manifestHash,
      ...(input.manifestUri && { manifestUri: input.manifestUri }),
      manifest: input.manifest,
      permissionModel: input.manifest.rights.permissionModel,
      rightsStatus: input.manifest.rights.status,
      licenseType: input.manifest.rights.licenseType,
      consentState: input.manifest.rights.consent.state,
      permittedUses: input.manifest.rights.permittedUses,
      prohibitedUses: input.manifest.rights.prohibitedUses,
    },
    licensee: {
      ...(input.licenseeAddress && { address: input.licenseeAddress }),
      ...(input.agentId && { agentId: input.agentId }),
    },
    usage: {
      service: 'voice_generation',
      characterCount: input.characterCount,
      recordingId: input.recordingId,
      ...(input.model && { model: input.model }),
      generatedAt: issuedAt,
      output: input.output,
    },
    payment: {
      method: input.payment.method,
      currency: 'USDC',
      costUnits: input.payment.costUnits,
      ...(input.payment.chainId !== undefined && { chainId: input.payment.chainId }),
      ...(input.payment.txHash && { txHash: input.payment.txHash }),
      ...(input.payment.payer && { payer: input.payment.payer }),
      ...(input.payment.payee && { payee: input.payment.payee }),
      ...(input.payment.paymentNonce && { paymentNonce: input.payment.paymentNonce }),
    },
    provenance: {
      hashAlgorithm: 'sha256',
      canonicalization: 'json-canonical-v1',
      storage: {
        status: 'not_configured',
        backend: 'none',
      },
    },
    limitations: input.manifest.limitations,
  });

  const receiptHash = await computeVoiceLicenseReceiptHash(draft);
  return VoiceLicenseReceiptSchema.parse({
    ...draft,
    provenance: {
      ...draft.provenance,
      receiptHash,
    },
  });
}

export { finalizeVoiceLicenseReceiptStorage } from '@voisss/shared';
