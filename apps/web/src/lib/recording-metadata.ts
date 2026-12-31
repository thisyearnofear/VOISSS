const ONCHAIN_METADATA_BYTE_LIMIT = 2048;

type HumanityCertificate = {
  status?: string;
  badge?: string;
  confidence?: number;
  verdict?: string;
};

type Analysis = {
  provider?: string;
  model?: string;
  humanityCertificate?: HumanityCertificate;
};

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function clip(value: unknown, max: number): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  return value.trim().slice(0, max);
}

function compactAnalysis(analysis?: Analysis): Record<string, unknown> | undefined {
  if (!analysis) return undefined;
  const compact: Record<string, unknown> = {};
  const provider = clip(analysis.provider, 48);
  const model = clip(analysis.model, 64);
  if (provider) compact.provider = provider;
  if (model) compact.model = model;
  return Object.keys(compact).length > 0 ? compact : undefined;
}

function compactCertificate(analysis?: Analysis): Record<string, unknown> | undefined {
  const certificate = analysis?.humanityCertificate;
  if (!certificate) return undefined;
  const compact: Record<string, unknown> = {
    ...(clip(certificate.status, 32) && { status: clip(certificate.status, 32) }),
    ...(clip(certificate.badge, 80) && { badge: clip(certificate.badge, 80) }),
    ...(typeof certificate.confidence === "number" && { confidence: certificate.confidence }),
    ...(clip(certificate.verdict, 240) && { verdict: clip(certificate.verdict, 240) }),
  };
  return Object.keys(compact).length > 0 ? compact : undefined;
}

function normalizeTags(tags: string[] = []): string[] {
  return [...new Set(
    tags
      .map((tag) => tag.trim().slice(0, 32))
      .filter(Boolean)
  )].slice(0, 8);
}

function serialize(input: {
  description: string;
  tags: string[];
  analysis?: Analysis;
  licenseTerms?: Record<string, unknown>;
}): string {
  const analysis = compactAnalysis(input.analysis);
  const humanityCertificate = compactCertificate(input.analysis);
  const tags = normalizeTags(input.tags);
  return JSON.stringify({
    ...(input.description && { description: input.description }),
    ...(tags.length > 0 && { tags }),
    ...(analysis && { analysis }),
    ...(humanityCertificate && { humanityCertificate }),
    ...(input.licenseTerms && { licenseTerms: input.licenseTerms }),
  });
}

/**
 * VoiceRecords stores metadata inline and reverts above 2048 bytes. Build the
 * metadata deliberately instead of letting wallets fail with an opaque
 * StringTooLong revert. Marketplace licenseTerms are load-bearing and are
 * never silently dropped; if they cannot fit even after optional description
 * and verbose analysis are removed, the caller gets a actionable error.
 */
export function buildOnchainRecordingMetadata(input: {
  description?: string;
  tags?: string[];
  analysis?: Analysis;
  licenseTerms?: Record<string, unknown>;
}): string {
  const description = (input.description || "").trim().slice(0, 500);
  const baseInput = {
    description,
    tags: input.tags || [],
    analysis: input.analysis,
    licenseTerms: input.licenseTerms,
  };

  let encoded = serialize(baseInput);
  if (byteLength(encoded) <= ONCHAIN_METADATA_BYTE_LIMIT) return encoded;

  // Long descriptions are editorial convenience, not rights evidence.
  encoded = serialize({ ...baseInput, description: description.slice(0, 160) });
  if (byteLength(encoded) <= ONCHAIN_METADATA_BYTE_LIMIT) return encoded;

  // Analysis is optional supporting evidence. Keep license terms and tags;
  // drop the analysis block before risking a chain revert.
  encoded = serialize({ ...baseInput, description: description.slice(0, 160), analysis: undefined });
  if (byteLength(encoded) <= ONCHAIN_METADATA_BYTE_LIMIT) return encoded;

  // Last editorial fallback: remove the description entirely.
  encoded = serialize({ ...baseInput, description: "", analysis: undefined });
  if (byteLength(encoded) <= ONCHAIN_METADATA_BYTE_LIMIT) return encoded;

  throw new Error(
    input.licenseTerms
      ? "License metadata is too large for the current VoiceRecords on-chain metadata limit. Reduce selected/tags metadata or wait for hash-referenced license terms."
      : "Recording metadata is too large for the VoiceRecords on-chain metadata limit. Shorten the description or tags."
  );
}
