/**
 * WebMCP Integration for VOISSS
 *
 * Exposes honest, browser-local voice marketplace tools to AI agents. The
 * tools mirror the real product semantics:
 *  - catalog voices are split between provider generation inventory and
 *    contributor license inventory;
 *  - previews are ephemeral audio/mpeg streams capped by the browser budget;
 *  - license purchase is prepared for wallet execution, never fake-completed;
 *  - paid generation returns license manifest/receipt evidence.
 */

// ---------------------------------------------------------------------------
// Native WebMCP only. No third-party polyfill is currently bundled; unsupported
// browsers simply skip registration rather than executing missing/remote code.
// ---------------------------------------------------------------------------

interface MarketplaceApiVoice {
  id: string;
  contractVoiceId?: string;
  metadata?: { title?: string };
  voiceProfile?: {
    tone?: string;
    language?: string;
    accent?: string;
    tags?: string[];
  };
  price?: string;
  licenseType?: 'exclusive' | 'non-exclusive';
  contributorAddress?: string;
  source?: 'platform';
  sampleUrl?: string;
  licenseManifestUrl?: string;
  licenseTerms?: Record<string, unknown>;
}

interface VoiceToolResult {
  id: string;
  contractVoiceId?: string;
  name: string;
  source: 'platform' | 'contributor';
  generationEnabled: boolean;
  rightsModel: 'provider_terms' | 'contributor_license';
  tone?: string;
  language?: string;
  accent?: string;
  tags: string[];
  licenseType?: string;
  priceUsdcAtomic?: string;
  contributor?: string;
  previewUrl?: string;
  manifestUrl: string;
  detailUrl: string;
}

function toToolVoice(voice: MarketplaceApiVoice): VoiceToolResult {
  const isPlatform = voice.source === 'platform';
  const manifestUrl =
    voice.licenseManifestUrl ||
    `/api/licenses/manifest?voiceId=${encodeURIComponent(voice.contractVoiceId || voice.id)}`;
  return {
    id: voice.id,
    contractVoiceId: voice.contractVoiceId,
    name: voice.metadata?.title || voice.id,
    source: isPlatform ? 'platform' : 'contributor',
    generationEnabled: isPlatform,
    rightsModel: isPlatform ? 'provider_terms' : 'contributor_license',
    tone: voice.voiceProfile?.tone,
    language: voice.voiceProfile?.language,
    accent: voice.voiceProfile?.accent,
    tags: voice.voiceProfile?.tags || [],
    licenseType: voice.licenseType,
    priceUsdcAtomic: isPlatform ? undefined : voice.price,
    contributor: isPlatform ? undefined : voice.contributorAddress,
    previewUrl: voice.sampleUrl,
    manifestUrl,
    detailUrl: `/marketplace/voices/${encodeURIComponent(voice.id)}`,
  };
}

function buildFilterParams(filters: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `/api/marketplace/voices?${qs}` : '/api/marketplace/voices';
}

async function fetchVoices(filters?: Record<string, string | undefined>): Promise<VoiceToolResult[]> {
  const res = await fetch(buildFilterParams(filters ?? {}));
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.error || `Voice catalog failed (${res.status})`);
  return ((data.data?.voices || []) as MarketplaceApiVoice[]).map(toToolVoice);
}

function findVoice(voices: VoiceToolResult[], id: string): VoiceToolResult | undefined {
  const normalized = id.replace(/^voice_/, '');
  return voices.find(
    (voice) =>
      voice.id === id ||
      voice.contractVoiceId === id ||
      voice.contractVoiceId === normalized ||
      voice.id === `voice_${normalized}` ||
      voice.id === `platform_${id}`
  );
}

export async function initWebMCP(): Promise<void> {
  const ctx = typeof window !== 'undefined' ? (window.document as any).modelContext : undefined;
  if (!ctx) {
    console.debug('[VOISSS WebMCP] No modelContext available — skipping tool registration');
    return;
  }

  await ctx.registerTool({
    name: 'list_voices',
    description:
      'Browse VOISSS voice inventory. Results explicitly separate generation-enabled provider catalog voices (provider_terms) from contributor license listings (contributor_license). Returns manifest and detail URLs so agents can inspect rights instead of inferring them.',
    inputSchema: {
      type: 'object',
      properties: {
        language: { type: 'string', description: '2-letter language code, e.g. en, es, fr, de' },
        tone: {
          type: 'string',
          enum: ['professional', 'casual', 'friendly', 'deep', 'energetic', 'calm', 'authoritative'],
          description: 'Voice tone or personality style',
        },
        licenseType: {
          type: 'string',
          enum: ['exclusive', 'non-exclusive'],
          description: 'Contributor license type to filter by',
        },
      },
    },
    async execute(params: { language?: string; tone?: string; licenseType?: string }) {
      try {
        const voices = await fetchVoices({
          language: params.language,
          tone: params.tone,
          licenseType: params.licenseType,
        });
        return { voices, total: voices.length };
      } catch (err) {
        return { error: 'Failed to fetch voices', details: String(err) };
      }
    },
  });

  await ctx.registerTool({
    name: 'play_voice_sample',
    description:
      'Resolve the sample/detail URL for a voice. This tool does not bypass the shared browser player; if the sample is not already visible, it returns the canonical detail page where the user can play it.',
    inputSchema: {
      type: 'object',
      required: ['voiceId'],
      properties: {
        voiceId: { type: 'string', description: 'VOISSS voice id or contract voice id' },
      },
    },
    async execute(params: { voiceId: string }) {
      try {
        const voices = await fetchVoices();
        const voice = findVoice(voices, params.voiceId);
        if (!voice) return { status: 'not_found', voiceId: params.voiceId };
        return {
          status: voice.previewUrl ? 'sample_available' : 'sample_unavailable',
          voice,
          detailUrl: voice.detailUrl,
          note: 'Open detailUrl to use the shared VOISSS player and inspect rights context.',
        };
      } catch (err) {
        return { error: 'sample_lookup_failed', details: String(err) };
      }
    },
  });

  await ctx.registerTool({
    name: 'get_voice_details',
    description:
      'Get detailed voice information including source, generation capability, license type, contributor address when present, and the machine-readable license manifest URL.',
    inputSchema: {
      type: 'object',
      required: ['voiceId'],
      properties: {
        voiceId: { type: 'string', description: 'VOISSS voice id or contract voice id' },
      },
    },
    async execute(params: { voiceId: string }) {
      try {
        const voices = await fetchVoices();
        const voice = findVoice(voices, params.voiceId);
        if (voice) return voice;
        return { error: 'Voice not found', voiceId: params.voiceId };
      } catch (err) {
        return { error: 'Failed to fetch voice details', details: String(err) };
      }
    },
  });

  await ctx.registerTool({
    name: 'license_voice',
    description:
      'Prepare an on-chain contributor license purchase through VoiceLicenseMarket. Returns exact USDC approve and purchaseLicense transactions for the licensee wallet. This tool never marks a license complete without wallet execution. Provider catalog voices are not contributor license inventory.',
    inputSchema: {
      type: 'object',
      required: ['voiceId', 'licenseeAddress'],
      properties: {
        voiceId: { type: 'string', description: 'Numeric on-chain contributor voice id or VOISSS voice id' },
        licenseeAddress: { type: 'string', description: '0x wallet that will execute the purchase and become licensee' },
        licenseType: { type: 'string', enum: ['exclusive', 'non-exclusive'], description: 'Must match the listing type when supplied' },
      },
    },
    async execute(params: { voiceId: string; licenseeAddress: string; licenseType?: 'exclusive' | 'non-exclusive' }) {
      try {
        const res = await fetch('/api/marketplace/license/prepare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          return { error: 'license_preparation_failed', status: res.status, details: data.error || data };
        }
        return {
          ...data.data,
          executionNote: 'Ask the user/agent wallet to execute the returned transactions in order. Verify the purchase transaction on Base before treating the license as active.',
        };
      } catch (err) {
        return { error: 'license_preparation_failed', details: String(err) };
      }
    },
  });

  await ctx.registerTool({
    name: 'vocalize',
    description:
      'Generate speech from text. preview:true returns ephemeral audio/mpeg as a browser object URL, is limited to 500 characters, and shares the browser preview budget. Non-preview generation is paid through x402 and returns audio plus license manifest/receipt evidence; without payment this tool returns the payment requirements instead of pretending success.',
    inputSchema: {
      type: 'object',
      required: ['text', 'voiceId'],
      properties: {
        text: { type: 'string', description: 'Text to synthesize. Browser previews are capped at 500 characters.' },
        voiceId: { type: 'string', description: 'Generation-enabled provider voice id' },
        agentAddress: { type: 'string', description: '0x payer/agent address for paid generation only; never send this for previews' },
        preview: { type: 'boolean', description: 'Use the free ephemeral browser preview path', default: true },
      },
    },
    async execute(params: { text: string; voiceId: string; agentAddress?: string; preview?: boolean }) {
      const preview = params.preview !== false;
      if (preview && params.text.length > 500) {
        return { error: 'preview_too_long', details: 'Browser previews are limited to 500 characters.' };
      }
      try {
        const res = await fetch('/api/agents/vocalize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: params.text,
            voiceId: params.voiceId,
            ...(preview ? {} : params.agentAddress ? { agentAddress: params.agentAddress } : {}),
            preview,
          }),
        });

        if (preview && res.ok && (res.headers.get('content-type') || '').includes('audio/')) {
          const blob = await res.blob();
          const objectUrl = URL.createObjectURL(blob);
          return {
            status: 'preview_ready',
            audioUrl: objectUrl,
            ephemeral: true,
            recordingId: res.headers.get('x-voisss-recording-id'),
            model: res.headers.get('x-voisss-model'),
            note: 'Preview audio is ephemeral and does not include a paid license receipt.',
          };
        }

        const data = await res.json().catch(() => null);
        if (res.status === 402) {
          return {
            error: 'payment_required',
            requirements: data?.accepts || (data?.requirements ? [data.requirements] : []),
            note: 'Sign the x402 payment with the payer wallet and retry with X-PAYMENT. Do not treat this as completed generation.',
          };
        }
        if (res.ok && data?.success) {
          return {
            status: 'generated',
            audioUrl: data.data.audioUrl,
            cost: data.data.cost,
            recordingId: data.data.recordingId,
            license: data.data.license,
          };
        }
        return { error: 'generation_failed', status: res.status, details: data?.error || data || res.statusText };
      } catch (err) {
        return { error: 'generation_failed', details: String(err) };
      }
    },
  });

  console.info('[VOISSS WebMCP] 5 honest tools registered successfully');
}
