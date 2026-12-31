import { createPublicClient, decodeEventLog, http, type Address } from "viem";
import { base } from "viem/chains";
import { VoiceLicenseMarketABI } from "@/contracts/VoiceLicenseMarketABI";
import { VoiceRecordsABI } from "@/contracts/VoiceRecordsABI";

type LicenseType = "exclusive" | "non-exclusive";
type Source = "envio" | "rpc" | "catalog";

export interface MarketplaceVoice {
  id: string;
  contractVoiceId: string;
  contributorAddress: string;
  price: string;
  licenseType: LicenseType;
  voiceProfile: {
    tone?: string;
    pitch?: string;
    language?: string;
    accent?: string;
    tags?: string[];
  };
  metadata: {
    title?: string;
    duration?: number;
    sampleRate?: number;
    ipfsHash?: string;
    createdAt?: number;
    updatedAt?: number;
  };
  stats: {
    views: number;
    purchases: number;
    usageCount: number;
  };
  status: "approved" | "delisted";
  // "platform" = ElevenLabs catalog voice (pay-per-use via vocalize);
  // absent/undefined = on-chain licensed listing.
  source?: "platform";
  sampleUrl?: string;
  reputation?: {
    trustScore: number;
    reputation: number;
    threatLevel: 'green' | 'yellow' | 'orange' | 'red';
  };
  trust: {
    badge: string;
    status: "verified" | "review" | "provenance";
    source: Source;
    details: string;
  };
  provenance: {
    source: Source;
    contractAddress?: string;
    listingTxHash?: string;
    listedAt?: number;
  };
  licenseTerms?: Record<string, unknown>;
  licenseManifestUrl?: string;
}

interface ListingFilters {
  language?: string | null;
  tone?: string | null;
  minPrice?: string | null;
  maxPrice?: string | null;
  licenseType?: LicenseType | null;
  contributor?: string | null;
}

type ListingAccumulator = {
  voiceId: bigint;
  contributor: Address;
  price: bigint;
  isExclusive: boolean;
  isActive: boolean;
  totalSales: bigint;
  totalUsage: bigint;
  transactionHash?: string;
  listedAt?: number;
  source: Source;
};

const marketAddress = process.env.NEXT_PUBLIC_VOICE_LICENSE_MARKET_ADDRESS as
  | Address
  | undefined;
const voiceRecordsAddress = process.env.NEXT_PUBLIC_VOICE_RECORDS_CONTRACT as
  | Address
  | undefined;
const rpcUrl =
  process.env.BASE_RPC_URL ||
  process.env.NEXT_PUBLIC_BASE_RPC_URL ||
  "https://mainnet.base.org";
const ipfsGateway =
  process.env.NEXT_PUBLIC_IPFS_GATEWAY_URL || "https://gateway.pinata.cloud/ipfs/";
const envioIndexerUrl = process.env.ENVIO_INDEXER_URL;
// Canonical: VOISSS_BACKEND_URL (harmonized). Legacy aliases kept for zero-downtime
// migration — VOISSS_API / NEXT_PUBLIC_VOISSS_API / VOISSS_PROCESSING_URL are
// all honored. Remove aliases once Worker + Hetzner envs are rotated.
const backendApiUrl =
  process.env.VOISSS_BACKEND_URL ||
  process.env.VOISSS_PROCESSING_URL ||
  process.env.NEXT_PUBLIC_VOISSS_BACKEND_URL ||
  process.env.NEXT_PUBLIC_VOISSS_PROCESSING_URL ||
  process.env.VOISSS_API ||
  process.env.NEXT_PUBLIC_VOISSS_API;

const client = createPublicClient({
  chain: base,
  transport: http(rpcUrl),
});

function normalizeMetadata(metadata: unknown): Record<string, unknown> {
  if (!metadata) {
    return {};
  }

  if (typeof metadata === "object") {
    return metadata as Record<string, unknown>;
  }

  if (typeof metadata === "string") {
    try {
      return JSON.parse(metadata) as Record<string, unknown>;
    } catch {
      return { summary: metadata };
    }
  }

  return {};
}

function toTextArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string");
}

function buildSampleUrl(ipfsHash?: string) {
  if (!ipfsHash) {
    return undefined;
  }

  return `${ipfsGateway}${ipfsHash}`;
}

function applyFilters(
  voices: MarketplaceVoice[],
  filters: ListingFilters
): MarketplaceVoice[] {
  return voices.filter((voice) => {
    if (
      filters.language &&
      voice.voiceProfile.language !== filters.language
    ) {
      return false;
    }

    if (
      filters.tone &&
      voice.voiceProfile.tone?.toLowerCase() !== filters.tone.toLowerCase()
    ) {
      return false;
    }

    if (filters.licenseType && voice.licenseType !== filters.licenseType) {
      return false;
    }

    if (
      filters.contributor &&
      voice.contributorAddress.toLowerCase() !== filters.contributor.toLowerCase()
    ) {
      return false;
    }

    if (filters.minPrice && BigInt(voice.price) < BigInt(filters.minPrice)) {
      return false;
    }

    if (filters.maxPrice && BigInt(voice.price) > BigInt(filters.maxPrice)) {
      return false;
    }

    return true;
  });
}

async function fetchEnvioListings(): Promise<ListingAccumulator[] | null> {
  if (!envioIndexerUrl || !marketAddress) {
    return null;
  }

  const query = `
    query MarketplaceListings {
      voiceListeds(orderBy: blockTimestamp, orderDirection: desc) {
        voiceId
        contributor
        price
        isExclusive
        transactionHash
        blockTimestamp
      }
      voiceDelisteds {
        voiceId
      }
      licensePurchaseds {
        voiceId
      }
      usageReporteds {
        voiceId
        usageCount
      }
    }
  `;

  const response = await fetch(envioIndexerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Envio indexer request failed: ${response.status}`);
  }

  const payload = await response.json();
  if (payload.errors?.length) {
    throw new Error(payload.errors[0]?.message || "Envio indexer error");
  }

  const data = payload.data;
  if (!data?.voiceListeds) {
    return null;
  }

  const delisted = new Set(
    (data.voiceDelisteds as Array<{ voiceId: string }> | undefined)?.map(
      (item) => item.voiceId
    ) || []
  );

  const salesCount = new Map<string, bigint>();
  for (const item of (data.licensePurchaseds as Array<{ voiceId: string }> | undefined) || []) {
    salesCount.set(
      item.voiceId,
      (salesCount.get(item.voiceId) || 0n) + 1n
    );
  }

  const usageCount = new Map<string, bigint>();
  for (const item of (data.usageReporteds as Array<{ voiceId: string; usageCount: string }> | undefined) || []) {
    usageCount.set(
      item.voiceId,
      (usageCount.get(item.voiceId) || 0n) + BigInt(item.usageCount || "0")
    );
  }

  const deduped = new Map<string, ListingAccumulator>();
  for (const item of data.voiceListeds as Array<Record<string, string | boolean>>) {
    const voiceId = String(item.voiceId);
    if (deduped.has(voiceId)) {
      continue;
    }

    deduped.set(voiceId, {
      voiceId: BigInt(voiceId),
      contributor: item.contributor as Address,
      price: BigInt(String(item.price)),
      isExclusive: Boolean(item.isExclusive),
      isActive: !delisted.has(voiceId),
      totalSales: salesCount.get(voiceId) || 0n,
      totalUsage: usageCount.get(voiceId) || 0n,
      transactionHash: String(item.transactionHash || ""),
      listedAt: Number(item.blockTimestamp || "0") * 1000,
      source: "envio",
    });
  }

  return [...deduped.values()].filter((item) => item.isActive);
}

async function fetchRpcListings(): Promise<ListingAccumulator[]> {
  if (!marketAddress) {
    return [];
  }

  const logs = await client.getLogs({
    address: marketAddress,
    fromBlock: 0n,
  });

  const listings = new Map<string, ListingAccumulator>();
  const purchaseCounts = new Map<string, bigint>();
  const usageCounts = new Map<string, bigint>();
  const delisted = new Set<string>();

  for (const log of logs) {
    try {
      const decoded = decodeEventLog({
        abi: VoiceLicenseMarketABI,
        data: log.data,
        topics: log.topics,
      });

      if (decoded.eventName === "VoiceListed") {
        const block = await client.getBlock({ blockHash: log.blockHash! });
        const voiceId = decoded.args.voiceId.toString();

        listings.set(voiceId, {
          voiceId: decoded.args.voiceId,
          contributor: decoded.args.contributor,
          price: decoded.args.price,
          isExclusive: decoded.args.isExclusive,
          isActive: true,
          totalSales: purchaseCounts.get(voiceId) || 0n,
          totalUsage: usageCounts.get(voiceId) || 0n,
          transactionHash: log.transactionHash,
          listedAt: Number(block.timestamp) * 1000,
          source: "rpc",
        });
      }

      if (decoded.eventName === "VoiceDelisted") {
        delisted.add(decoded.args.voiceId.toString());
      }

      if (decoded.eventName === "LicensePurchased") {
        const voiceId = decoded.args.voiceId.toString();
        purchaseCounts.set(voiceId, (purchaseCounts.get(voiceId) || 0n) + 1n);
      }

      if (decoded.eventName === "UsageReported") {
        const voiceId = decoded.args.voiceId.toString();
        usageCounts.set(
          voiceId,
          (usageCounts.get(voiceId) || 0n) + decoded.args.usageCount
        );
      }
    } catch {
      continue;
    }
  }

  return [...listings.values()]
    .map((item) => ({
      ...item,
      isActive: item.isActive && !delisted.has(item.voiceId.toString()),
      totalSales: purchaseCounts.get(item.voiceId.toString()) || item.totalSales,
      totalUsage: usageCounts.get(item.voiceId.toString()) || item.totalUsage,
    }))
    .filter((item) => item.isActive);
}

type CurrentListingState = {
  contributor: Address;
  price: bigint;
  isExclusive: boolean;
  isActive: boolean;
  totalSales: bigint;
  totalUsage: bigint;
};

/**
 * Events are discovery hints; current contract state is authoritative. This
 * matters for repricing because VoicePriceUpdated does not mutate the original
 * VoiceListed event, and for delisting because historical event scans are easy
 * to get wrong. Multicall keeps the read bounded for small catalogs.
 */
async function fetchCurrentListingStates(voiceIds: bigint[]): Promise<Map<string, CurrentListingState>> {
  if (!marketAddress || voiceIds.length === 0) {
    return new Map();
  }

  const results = await client.multicall({
    contracts: voiceIds.map((voiceId) => ({
      address: marketAddress,
      abi: VoiceLicenseMarketABI as any,
      functionName: 'getListing',
      args: [voiceId],
    })),
    allowFailure: true,
  });

  const states = new Map<string, CurrentListingState>();
  results.forEach((entry, index) => {
    if (entry.status !== 'success' || !entry.result) return;
    const value = entry.result as any;
    const state: CurrentListingState = {
      contributor: value.contributor ?? value[0],
      price: BigInt(value.price ?? value[1] ?? 0),
      isExclusive: Boolean(value.isExclusive ?? value[2]),
      isActive: Boolean(value.isActive ?? value[3]),
      totalSales: BigInt(value.totalSales ?? value[4] ?? 0),
      totalUsage: BigInt(value.totalUsage ?? value[5] ?? 0),
    };
    states.set(voiceIds[index].toString(), state);
  });
  return states;
}

async function fetchRecordingMetadata(voiceIds: bigint[]) {
  if (!voiceRecordsAddress || voiceIds.length === 0) {
    return new Map<string, unknown>();
  }

  const entries = await Promise.all(
    voiceIds.map(async (voiceId) => {
      try {
        const result = await client.readContract({
          address: voiceRecordsAddress,
          abi: VoiceRecordsABI as any,
          functionName: "getRecording",
          args: [voiceId],
        });

        return [voiceId.toString(), { result }] as const;
      } catch {
        return [voiceId.toString(), null] as const;
      }
    })
  );

  return new Map(entries);
}

function buildVoiceProfile(
  metadata: Record<string, unknown>,
  fallbackTitle?: string
) {
  const tags = toTextArray(metadata.tags);

  return {
    tone:
      typeof metadata.tone === "string"
        ? metadata.tone
        : fallbackTitle?.split("-")[1]?.trim() || "Authentic",
    pitch: typeof metadata.pitch === "string" ? metadata.pitch : "medium",
    language:
      typeof metadata.language === "string" ? metadata.language : "en-US",
    accent: typeof metadata.accent === "string" ? metadata.accent : "Unknown",
    tags,
  };
}

function buildTrust(metadata: Record<string, unknown>, source: Source) {
  const humanity =
    typeof metadata.humanityCertificate === "object" &&
    metadata.humanityCertificate !== null
      ? (metadata.humanityCertificate as Record<string, unknown>)
      : null;

  const humanityStatus =
    typeof humanity?.status === "string" ? humanity.status : undefined;
  const humanityBadge =
    typeof humanity?.badge === "string" ? humanity.badge : undefined;
  const humanityVerdict =
    typeof humanity?.verdict === "string" ? humanity.verdict : undefined;

  if (humanityStatus === "human-like" || humanityStatus === "verified-human") {
    return {
      badge: humanityBadge || "Human-likeness signal",
      status: "provenance" as const,
      source,
      details:
        "Automated analysis suggests human-like audio characteristics. This does not verify identity, consent, ownership, or licensing rights.",
    };
  }

  if (humanityStatus === "review-needed" || humanityStatus === "uncertain") {
    return {
      badge: humanityBadge || "Rights review",
      status: "review" as const,
      source,
      details:
        humanityVerdict || "Sample needs manual review before stronger provenance or rights claims.",
    };
  }

  return {
    badge: "Onchain Provenance",
    status: "provenance" as const,
    source,
    details: "Listing source is live Base contract state with a VoiceRecords ownership cross-check. This is provenance evidence, not independent legal verification.",
  };
}

function extractLicenseTerms(metadata: Record<string, unknown>): Record<string, unknown> | undefined {
  const candidate = metadata.licenseTerms ?? metadata.license ?? metadata.rights;
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    return undefined;
  }
  return candidate as Record<string, unknown>;
}

export async function getMarketplaceListings(
  filters: ListingFilters = {}
): Promise<MarketplaceVoice[]> {
  const indexedListings =
    (await fetchEnvioListings().catch((error) => {
      console.warn("Envio indexer unavailable, falling back to RPC:", error);
      return null;
    })) || (await fetchRpcListings());

  const voiceIds = indexedListings.map((listing) => listing.voiceId);
  const [metadataMap, currentStates] = await Promise.all([
    fetchRecordingMetadata(voiceIds),
    fetchCurrentListingStates(voiceIds),
  ]);

  const voices = indexedListings.flatMap((eventListing) => {
    const currentState = currentStates.get(eventListing.voiceId.toString());
    if (!currentState?.isActive) {
      return [];
    }
    const listing = {
      ...eventListing,
      contributor: currentState.contributor,
      price: currentState.price,
      isExclusive: currentState.isExclusive,
      isActive: currentState.isActive,
      totalSales: currentState.totalSales,
      totalUsage: currentState.totalUsage,
    };
    const recordingResult = metadataMap.get(listing.voiceId.toString());
    const recording =
      recordingResult && typeof recordingResult === "object" && "result" in recordingResult
        ? (recordingResult as { result?: readonly unknown[] })
        : null;

    const tuple = Array.isArray(recording?.result)
      ? recording?.result
      : undefined;
    const ipfsHash = typeof tuple?.[1] === "string" ? tuple[1] : undefined;
    const title = typeof tuple?.[2] === "string" ? tuple[2] : undefined;
    const rawMetadata = typeof tuple?.[3] === "string" ? tuple[3] : undefined;
    const createdAt =
      typeof tuple?.[5] === "bigint" ? Number(tuple[5]) * 1000 : undefined;

    const owner = typeof tuple?.[0] === "string" ? tuple[0] : undefined;
    const hasOwner = Boolean(owner && /^0x[a-fA-F0-9]{40}$/.test(owner) && owner !== "0x0000000000000000000000000000000000000000");
    if (!hasOwner || owner!.toLowerCase() !== listing.contributor.toLowerCase()) {
      // VoiceLicenseMarket itself does not prove that the listing signer owns
      // the referenced VoiceRecords token. Do not sell or advertise inventory
      // whose listing contributor cannot be tied back to the provenance owner.
      console.warn("[marketplace-indexer] excluding listing with missing/mismatched VoiceRecords owner", {
        voiceId: listing.voiceId.toString(),
        contributor: listing.contributor,
        owner,
      });
      return [];
    }

    const parsedMetadata = normalizeMetadata(rawMetadata);
    const voiceProfile = buildVoiceProfile(parsedMetadata, title);
    const trust = buildTrust(parsedMetadata, listing.source);

    return [{
      id: `voice_${listing.voiceId.toString()}`,
      contractVoiceId: listing.voiceId.toString(),
      contributorAddress: listing.contributor,
      price: listing.price.toString(),
      licenseType: listing.isExclusive ? "exclusive" : "non-exclusive",
      voiceProfile,
      metadata: {
        title,
        duration:
          typeof parsedMetadata.duration === "number"
            ? parsedMetadata.duration
            : undefined,
        sampleRate:
          typeof parsedMetadata.sampleRate === "number"
            ? parsedMetadata.sampleRate
            : undefined,
        ipfsHash,
        createdAt,
        updatedAt:
          typeof parsedMetadata.updatedAt === "number"
            ? parsedMetadata.updatedAt
            : undefined,
      },
      stats: {
        views:
          typeof parsedMetadata.views === "number" ? parsedMetadata.views : 0,
        purchases: Number(listing.totalSales),
        usageCount: Number(listing.totalUsage),
      },
      status: listing.isActive ? "approved" : "delisted",
      sampleUrl: buildSampleUrl(ipfsHash),
      trust,
      licenseTerms: extractLicenseTerms(parsedMetadata),
      provenance: {
        source: listing.source,
        contractAddress: marketAddress,
        listingTxHash: listing.transactionHash,
        listedAt: listing.listedAt,
      },
    }] satisfies MarketplaceVoice[];
  });

  return applyFilters(voices, filters);
}

// ─── Platform voices (ElevenLabs catalog) ────────────────────────────────
// The marketplace's day-one inventory: voices users can generate with right
// now via /api/agents/vocalize. On-chain licensed listings merge into the
// same grid as supply arrives (see getMarketplaceCatalog below).

interface ElevenLabsVoice {
  voice_id: string;
  name?: string;
  description?: string;
  preview_url?: string;
  category?: string;
  labels?: {
    accent?: string;
    age?: string;
    gender?: string;
    use_case?: string;
    descriptive?: string;
    language?: string;
    contributor?: string;
    [key: string]: string | undefined;
  };
}

function normalizeLanguage(language?: string, accent?: string): string {
  if (!language) return "en-US";
  if (language === "en") {
    return accent === "british" ? "en-GB" : "en-US";
  }
  return language;
}

function isProviderCatalogVoice(v: ElevenLabsVoice): boolean {
  // ElevenLabs account voices can include contributor clones/generated voices.
  // Those are not public provider-catalog inventory and must never become
  // browsable or generation-capable merely because they exist in the shared
  // provider account.
  return v.category === 'premade';
}

function mapPlatformVoice(v: ElevenLabsVoice): MarketplaceVoice {
  const labels = v.labels ?? {};
  const tags = [labels.use_case, labels.descriptive, labels.gender, labels.age]
    .filter((t): t is string => !!t)
    .map((t) => t.replace(/_/g, " "));

  return {
    id: `platform_${v.voice_id}`,
    // The ElevenLabs voice id doubles as the vocalize/demo voice id, so
    // Preview and "Try in demo" work against real generation infra.
    contractVoiceId: v.voice_id,
    contributorAddress: "0x0000000000000000000000000000000000000000",
    price: "0",
    licenseType: "non-exclusive",
    voiceProfile: {
      tone: labels.descriptive ?? v.name?.split(" - ")[1]?.split(",")[0]?.trim(),
      language: normalizeLanguage(labels.language, labels.accent),
      accent: labels.accent ?? "Neutral",
      tags,
    },
    metadata: { title: v.name },
    stats: { views: 0, purchases: 0, usageCount: 0 },
    status: "approved",
    source: "platform",
    sampleUrl: v.preview_url,
    trust: {
      badge: "Provider Catalog",
      status: "provenance",
      source: "catalog",
      details: "ElevenLabs catalog voice — instant generation under provider terms; VOISSS has not independently verified consent or commercial-use scope.",
    },
    provenance: { source: "catalog" },
  };
}

let providerRawCache: { voices: ElevenLabsVoice[]; at: number } | null = null;
const PLATFORM_TTL_MS = 60_000;

async function fetchRawProviderVoices(origin?: string): Promise<ElevenLabsVoice[]> {
  if (providerRawCache && Date.now() - providerRawCache.at < PLATFORM_TTL_MS) {
    return providerRawCache.voices;
  }

  // Prefer the web app's own server-side provider credentials. The legacy
  // nginx/backend proxy remains only as a compatibility fallback for the
  // current production split deployment.
  if (process.env.ELEVENLABS_API_KEY) {
    try {
      const res = await fetch('https://api.elevenlabs.io/v1/voices', {
        headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY },
        cache: 'no-store',
        signal: AbortSignal.timeout(8_000),
      });
      if (res.ok) {
        const data = await res.json();
        const raw: ElevenLabsVoice[] = Array.isArray(data?.voices) ? data.voices : [];
        if (raw.length > 0) {
          providerRawCache = { voices: raw, at: Date.now() };
          return raw;
        }
      }
    } catch {
      // Fall through to compatibility proxies.
    }
  }

  const candidates = [
    // backend /api/voices catalog reads are intentionally public inventory
    // metadata; generation and contributor-owned clone enumeration are not.
    origin ? `${origin}/api/voices` : null,
    backendApiUrl ? `${backendApiUrl}/api/voices` : null,
  ].filter((u): u is string => !!u);

  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const raw: ElevenLabsVoice[] = Array.isArray(data?.voices)
        ? data.voices
        : [];
      if (raw.length === 0) continue;
      providerRawCache = { voices: raw, at: Date.now() };
      return raw;
    } catch {
      continue;
    }
  }

  return [];
}

async function fetchPlatformVoices(origin?: string): Promise<MarketplaceVoice[]> {
  const raw = await fetchRawProviderVoices(origin);
  return raw.filter(isProviderCatalogVoice).map(mapPlatformVoice);
}

export interface ContributorProviderVoice {
  voiceId: string;
  name?: string;
  category?: string;
  contributorAddress: string;
}

/**
 * Provider voices explicitly tagged by the server-side clone flow as belonging
 * to a contributor. These are private/controlled provider inventory, not
 * marketplace inventory. They may be used only in authenticated owner-only
 * contributor tooling until a explicit license + generation binding exists.
 */
export async function getContributorProviderVoices(
  ownerAddress: string,
  origin?: string
): Promise<ContributorProviderVoice[]> {
  const normalizedOwner = ownerAddress.toLowerCase();
  const raw = await fetchRawProviderVoices(origin);
  return raw
    .filter((voice) =>
      voice.category !== 'premade' &&
      voice.labels?.contributor?.toLowerCase() === normalizedOwner
    )
    .map((voice) => ({
      voiceId: voice.voice_id,
      name: voice.name,
      category: voice.category,
      contributorAddress: voice.labels?.contributor || ownerAddress,
    }));
}

export async function getPlatformVoices(origin?: string): Promise<MarketplaceVoice[]> {
  return fetchPlatformVoices(origin);
}

/**
 * The full browsable catalog: on-chain licensed listings plus platform
 * (ElevenLabs) voices. Used by browse/detail/match surfaces — NOT by the
 * license purchase flow, which must only resolve contract-listed voices.
 */
export async function getMarketplaceCatalog(
  filters: ListingFilters = {},
  origin?: string
): Promise<MarketplaceVoice[]> {
  const [chainVoices, platformVoices] = await Promise.all([
    getMarketplaceListings({}),
    fetchPlatformVoices(origin).catch(() => [] as MarketplaceVoice[]),
  ]);
  return applyFilters([...chainVoices, ...platformVoices], filters);
}
