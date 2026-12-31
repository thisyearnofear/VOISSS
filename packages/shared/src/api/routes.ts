/**
 * VOISSS API Route Registry
 *
 * SINGLE SOURCE OF TRUTH for every HTTP endpoint exposed by the platform.
 *
 * The Next.js app router reads filesystem layout from apps/web/src/app/api/.../route.ts.
 * This file mirrors that layout in typed form, so we can:
 *
 *   1. Assert at build/CI time that the registry matches the filesystem
 *      (see scripts/check-routes.ts).
 *   2. Generate OpenAPI specs and human-readable API docs from one place.
 *   3. Mark routes as live / planned / deprecated to keep marketing claims honest.
 *   4. Group routes for doc navigation.
 *
 * Convention: dynamic segments use Next.js [param] form here. The OpenAPI
 * generator (Phase 7A) translates them to {param}.
 *
 * To add a new route:
 *   1. Add it to ROUTES below with status: 'live'.
 *   2. Run pnpm run check:routes -- the checker will confirm the file exists.
 *
 * To deprecate a route:
 *   - Change its status to 'deprecated' and add a deprecatedReason.
 *   - Do NOT delete it from the registry until the file is removed from disk.
 */

export type HttpMethod =
  | 'GET'
  | 'POST'
  | 'PUT'
  | 'PATCH'
  | 'DELETE'
  | 'OPTIONS'
  | 'HEAD';

export type RouteStatus = 'live' | 'planned' | 'deprecated';

export type AuthRequirement = 'none' | 'optional' | 'required' | 'admin';

export type RouteGroup =
  | 'agent'
  | 'marketplace'
  | 'engagement'
  | 'arkiv'
  | 'missions'
  | 'elevenlabs'
  | 'auth'
  | 'webhooks'
  | 'admin'
  | 'tools'
  | 'transcript'
  | 'studio'
  | 'system'
  | 'x402'
  | 'health'
  | 'user'
  | 'token'
  | 'analytics'
  | 'referral'
  | 'temp-audio'
  | 'base'
  | 'recordings';

export interface RouteDefinition {
  /** HTTP method */
  method: HttpMethod;
  /** API path, with Next.js `[param]` form for dynamic segments */
  path: string;
  /** Implementation status. 'planned' routes have no file. */
  status: RouteStatus;
  /** Doc grouping key */
  group: RouteGroup;
  /** One-line description */
  summary: string;
  /** Auth posture: does the caller need to prove anything? */
  auth: AuthRequirement;
  /** Longer description (optional) */
  description?: string;
  /** Free-form tags for filtering (optional) */
  tags?: string[];
  /** If deprecated, why and what to use instead (optional) */
  deprecatedReason?: string;
}

// =============================================================================
// Registry
// =============================================================================

export const ROUTES: readonly RouteDefinition[] = [
  // ---------- agent (external AI agent integration) ----------
  {
    method: 'GET',
    path: '/api/agents/vocalize',
    status: 'live',
    group: 'agent',
    summary: 'Get metered-generation pricing and payment-mode information',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/agents/vocalize',
    status: 'live',
    group: 'agent',
    summary: 'Generate AI voice from text with license evidence',
    auth: 'optional',
    description:
      'Generates voice through the configured provider. Paid traffic uses payer-signed exact x402 USDC on Base; OWS and Dynamic server-custody paths are retired. Authorization is verified before generation and settled only after generation plus durable IPFS storage succeed. Paid responses include manifest/receipt evidence.',
  },
  {
    method: 'POST',
    path: '/api/agents/vocalize/quote',
    status: 'live',
    group: 'agent',
    summary: 'Get a payment quote before vocalize',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/agents/generate-and-submit',
    status: 'deprecated',
    group: 'agent',
    summary: 'Generate voice and submit to mission in one call (retired — 410 Gone)',
    auth: 'optional',
    deprecatedReason: 'Missions/themes are retired. Use /api/agents/vocalize.',
  },
  {
    method: 'GET',
    path: '/api/agents/themes',
    status: 'deprecated',
    group: 'agent',
    summary: 'List active themes (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Missions/themes are retired. Use /api/marketplace/voices.',
  },
  {
    method: 'GET',
    path: '/api/agents/themes/[themeId]',
    status: 'deprecated',
    group: 'agent',
    summary: 'Get theme details (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Missions/themes are retired.',
  },
  {
    method: 'POST',
    path: '/api/agents/submit',
    status: 'deprecated',
    group: 'agent',
    summary: 'Submit a recording to a mission (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Mission submissions are retired. Contributors should use /sell.',
  },
  {
    method: 'POST',
    path: '/api/agents/register',
    status: 'deprecated',
    group: 'agent',
    summary: 'Register an agent for API access (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'x402 metered generation does not require registration; legacy registration returned unused API keys and trusted unauthenticated wallet addresses.',
  },
  {
    method: 'GET',
    path: '/api/agents/register',
    status: 'deprecated',
    group: 'agent',
    summary: 'Look up an agent profile (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'x402 metered generation does not require registration; legacy registration returned unused API keys and trusted unauthenticated wallet addresses.',
  },
  {
    method: 'GET',
    path: '/api/agents/verify',
    status: 'deprecated',
    group: 'agent',
    summary: 'Get a verification challenge (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Reverse-CAPTCHA agent proof is not a supported trust boundary for the focused API.',
  },
  {
    method: 'POST',
    path: '/api/agents/verify',
    status: 'deprecated',
    group: 'agent',
    summary: 'Submit a verification challenge response (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Reverse-CAPTCHA agent proof is not a supported trust boundary for the focused API.',
  },
  {
    method: 'GET',
    path: '/api/agents/events',
    status: 'deprecated',
    group: 'agent',
    summary: 'Poll agent events',
    auth: 'optional',
  },
  {
    method: 'POST',
    path: '/api/agents/events',
    status: 'deprecated',
    group: 'agent',
    summary: 'Subscribe to event types (webhook or future WS)',
    auth: 'optional',
  },
  {
    method: 'DELETE',
    path: '/api/agents/events',
    status: 'deprecated',
    group: 'agent',
    summary: 'Unsubscribe from events',
    auth: 'optional',
  },
  {
    method: 'GET',
    path: '/api/agents/market-intelligence',
    status: 'deprecated',
    group: 'agent',
    summary: 'Get market intelligence (retired — 410 Gone)',
    deprecatedReason: 'Scraping/report intelligence is outside the focused voice license-evidence product.',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/agents/market-intelligence',
    status: 'deprecated',
    group: 'agent',
    summary: 'Trigger market intelligence run (retired — 410 Gone)',
    deprecatedReason: 'Scraping/report intelligence is outside the focused voice license-evidence product.',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/agents/market-intelligence/stream',
    status: 'deprecated',
    group: 'agent',
    summary: 'Stream market intelligence results (retired — 410 Gone)',
    deprecatedReason: 'Scraping/report intelligence is outside the focused voice license-evidence product.',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/agents/conversational/market',
    status: 'deprecated',
    group: 'agent',
    summary: 'Conversational market endpoint (retired — 410 Gone)',
    deprecatedReason: 'Conversational market research is outside the focused voice license-evidence product.',
    auth: 'none',
  },
  {
    method: 'GET',
    path: '/api/agents/openapi.json',
    status: 'live',
    group: 'agent',
    summary: 'OpenAPI 3.0 spec (legacy hand-written; auto-gen coming)',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/agents/voice-clone',
    status: 'deprecated',
    group: 'agent',
    summary: 'Retired agent voice-clone surface (410 Gone)',
    auth: 'none',
    description:
      'Retired because cloning is a consent-bound contributor studio operation, not an anonymous agent capability.',
  },
  {
    method: 'GET',
    path: '/api/agents/voice-clone',
    status: 'deprecated',
    group: 'agent',
    summary: 'Retired agent voice-clone surface (GET; 410 Gone)',
    auth: 'none',
    description: 'GET returns an explicit retirement response.',
  },

  // ---------- marketplace ----------
  {
    method: 'GET',
    path: '/api/marketplace/voices',
    status: 'live',
    group: 'marketplace',
    summary: 'Browse voice listings',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/marketplace/license',
    status: 'deprecated',
    group: 'marketplace',
    summary: 'Purchase a voice license via x402 (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Plain x402 transfers cannot invoke VoiceLicenseMarket.purchaseLicense. Use /api/marketplace/license/prepare and wallet execution.',
  },
  {
    method: 'GET',
    path: '/api/marketplace/license',
    status: 'live',
    group: 'marketplace',
    summary: 'Read a licensee\'s on-chain license for one voice',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/marketplace/synthesize',
    status: 'deprecated',
    group: 'marketplace',
    summary: 'Synthesize a voice from a licensed listing (retired — 410 Gone)',
    auth: 'required',
    deprecatedReason: 'Never implemented; canonical generation is /api/agents/vocalize.',
  },
  {
    method: 'GET',
    path: '/api/marketplace/trends',
    status: 'deprecated',
    group: 'marketplace',
    summary: 'Get marketplace trends (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Experimental scraping surface outside the focused license-evidence product.',
  },

  {
    method: 'GET',
    path: '/api/licenses/manifest',
    status: 'live',
    group: 'marketplace',
    summary: 'Get a machine-readable voice license manifest',
    auth: 'none',
    description:
      'Builds the current v1 license manifest for a catalog voice. Unresolved provider voices are explicitly marked unverified rather than treated as contributor-licensed.',
  },
  {
    method: 'GET',
    path: '/api/licenses/receipts',
    status: 'live',
    group: 'marketplace',
    summary: 'Retrieve voice-generation license receipts',
    auth: 'none',
    description:
      'Lookup by receiptId, or list by paymentNonce/licenseeAddress/voiceId. paymentNonce is the x402 receipt-recovery path. Receipts expose durable-vs-ephemeral storage status.',
  },

  // ---------- engagement ----------
  {
    method: 'GET',
    path: '/api/engagement',
    status: 'deprecated',
    group: 'engagement',
    summary: 'Engagement metrics/actions (retired — 410 Gone)',
    deprecatedReason: 'Engagement rewards, achievements, streaks, and leaderboards are outside the focused product and were not durable payable entitlements.',
    auth: 'none',
    tags: ['unified'],
  },
  {
    method: 'POST',
    path: '/api/engagement',
    status: 'deprecated',
    group: 'engagement',
    summary: 'Engagement writes (retired — 410 Gone)',
    deprecatedReason: 'Engagement rewards, achievements, streaks, and leaderboards are outside the focused product and were not durable payable entitlements.',
    auth: 'none',
    tags: ['unified'],
  },

  // ---------- referral (legacy/separate from engagement) ----------
  {
    method: 'POST',
    path: '/api/referral/generate',
    status: 'deprecated',
    group: 'referral',
    summary: 'Generate referral code (retired — 410 Gone)',
    deprecatedReason: 'Referral rewards are outside the focused product and had no durable ledger.',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/referral/track',
    status: 'deprecated',
    group: 'referral',
    summary: 'Track referral click (retired — 410 Gone)',
    deprecatedReason: 'Referral rewards are outside the focused product and had no durable ledger.',
    auth: 'none',
  },

  // ---------- arkiv (decentralized data layer) ----------
  {
    method: 'POST',
    path: '/api/arkiv/save-insight',
    status: 'live',
    group: 'arkiv',
    summary: 'Save a VoiceInsight entity to Arkiv Rabdi',
    auth: 'required',
  },
  {
    method: 'POST',
    path: '/api/arkiv/save-certificate',
    status: 'live',
    group: 'arkiv',
    summary: 'Save a HumanityCertificate entity to Arkiv Rabdi',
    auth: 'required',
  },
  {
    method: 'POST',
    path: '/api/arkiv/save-batch',
    status: 'live',
    group: 'arkiv',
    summary: 'Create insight + certificate, link them, and transfer ownership',
    auth: 'required',
  },
  {
    method: 'GET',
    path: '/api/arkiv/query',
    status: 'live',
    group: 'arkiv',
    summary: 'Query Arkiv entities with filters',
    auth: 'none',
  },

  // ---------- missions ----------
  {
    method: 'GET',
    path: '/api/missions',
    status: 'deprecated',
    group: 'missions',
    summary: 'List active missions (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Missions retired. Use /sell (contributor) + /api/agents/vocalize (generation). Returns 410.',
  },
  {
    method: 'GET',
    path: '/api/missions/[id]',
    status: 'deprecated',
    group: 'missions',
    summary: 'Get a single mission by id (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Missions retired. Returns 410.',
  },
  {
    method: 'POST',
    path: '/api/missions/accept',
    status: 'deprecated',
    group: 'missions',
    summary: 'Accept a mission for a user (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Missions retired. Returns 410.',
  },
  {
    method: 'POST',
    path: '/api/missions/submit',
    status: 'deprecated',
    group: 'missions',
    summary: 'Submit a recording to a mission (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Missions retired. Returns 410.',
  },
  {
    method: 'POST',
    path: '/api/missions/create',
    status: 'deprecated',
    group: 'missions',
    summary: 'Create a new mission (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Missions retired. Returns 410.',
  },

  // ---------- elevenlabs ----------
  {
    method: 'POST',
    path: '/api/elevenlabs/import',
    status: 'deprecated',
    group: 'elevenlabs',
    summary: 'Import voices from an ElevenLabs account (retired — 410 Gone)',
    auth: 'none',
    description:
      'Retired because API-key possession did not prove sublicensing rights or complete publication. Use original contributor recordings instead.',
    deprecatedReason: 'ElevenLabs import is paused/retired pending verifiable provider terms and consent evidence.',
  },
  {
    method: 'POST',
    path: '/api/elevenlabs/list-voices',
    status: 'live',
    group: 'elevenlabs',
    summary: 'List provider-catalog voices available for authenticated transformation (POST-only at this path)',
    auth: 'required',
    tags: ['quirk'],
    description: 'Despite the GET-style path name, this is implemented as POST.',
  },
  {
    method: 'POST',
    path: '/api/elevenlabs/text-to-speech',
    status: 'deprecated',
    group: 'elevenlabs',
    summary: 'Text-to-speech via ElevenLabs (retired — 410 Gone)',
    auth: 'required',
    deprecatedReason: 'Use /api/agents/vocalize so generation is metered and license evidence is produced.',
  },
  {
    method: 'POST',
    path: '/api/elevenlabs/transform-voice',
    status: 'live',
    group: 'elevenlabs',
    summary: 'Speech-to-speech voice transformation',
    auth: 'required',
  },
  {
    method: 'POST',
    path: '/api/elevenlabs/clone-voice',
    status: 'live',
    group: 'elevenlabs',
    summary: 'Clone a contributor voice, archive reference samples to IPFS',
    auth: 'required',
  },
  {
    method: 'POST',
    path: '/api/elevenlabs/dub-audio',
    status: 'live',
    group: 'elevenlabs',
    summary: 'Dub audio to a target language',
    auth: 'required',
  },
  {
    method: 'GET',
    path: '/api/elevenlabs/get-models',
    status: 'live',
    group: 'elevenlabs',
    summary: 'List available ElevenLabs models',
    auth: 'none',
  },

  {
    method: 'POST',
    path: '/api/elevenlabs/transcribe',
    status: 'deprecated',
    group: 'elevenlabs',
    summary: 'Provider-specific transcription alias (retired — 410 Gone)',
    auth: 'required',
    deprecatedReason: 'Use canonical /api/transcript/transcribe.',
  },

  // ---------- studio / voice assistant ----------
  {
    method: 'POST',
    path: '/api/studio-insights/stream',
    status: 'live',
    group: 'studio',
    summary: 'Stream studio insights (SSE) for an audio file',
    auth: 'required',
  },
  {
    method: 'GET',
    path: '/api/voice-assistant',
    status: 'deprecated',
    group: 'studio',
    summary: 'Voice assistant status (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Conversational assistant scraping/actions are outside the focused license-evidence product.',
  },
  {
    method: 'POST',
    path: '/api/voice-assistant',
    status: 'deprecated',
    group: 'studio',
    summary: 'Send a message to the voice assistant (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Conversational assistant scraping/actions are outside the focused license-evidence product.',
  },

  // ---------- transcript ----------
  {
    method: 'POST',
    path: '/api/transcript/transcribe',
    status: 'live',
    group: 'transcript',
    summary: 'Transcribe an audio file',
    auth: 'required',
  },
  {
    method: 'POST',
    path: '/api/transcript/export',
    status: 'live',
    group: 'transcript',
    summary: 'Export a transcript',
    auth: 'required',
  },
  {
    method: 'POST',
    path: '/api/transcript/share-link',
    status: 'deprecated',
    group: 'transcript',
    summary: 'Generate a shareable transcript link (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'The endpoint minted /studio links even though /studio did not exist and transcripts were not persisted.',
  },

  // ---------- auth ----------
  {
    method: 'POST',
    path: '/api/auth/nonce',
    status: 'live',
    group: 'auth',
    summary: 'Get a SIWE nonce',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/auth/verify',
    status: 'live',
    group: 'auth',
    summary: 'Verify a SIWE signature',
    auth: 'none',
  },
  {
    method: 'GET',
    path: '/api/auth/verify-session',
    status: 'live',
    group: 'auth',
    summary: 'Check current session',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/auth/logout',
    status: 'live',
    group: 'auth',
    summary: 'End the current session',
    auth: 'none',
  },

  // ---------- user ----------
  {
    method: 'GET',
    path: '/api/user/missions',
    status: 'deprecated',
    group: 'user',
    summary: 'Get a user\'s accepted/completed missions (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Missions retired. Returns 410.',
  },
  {
    method: 'POST',
    path: '/api/user/token-balance',
    status: 'deprecated',
    group: 'user',
    summary: 'Token balance/tier lookup (retired — 410 Gone)',
    deprecatedReason: 'Core generation uses public metered x402 pricing rather than token-tier discounts.',
    auth: 'none',
  },

  // ---------- tokens ----------
  {
    method: 'POST',
    path: '/api/token/burn',
    status: 'deprecated',
    group: 'token',
    summary: 'Token burn action (retired — 410 Gone)',
    deprecatedReason: 'Token-burn actions are outside the focused license-evidence product.',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/tokens/check-papajams',
    status: 'deprecated',
    group: 'token',
    summary: 'PapaJams token check (retired — 410 Gone)',
    deprecatedReason: 'Creator-token gating is outside the focused license-evidence product.',
    auth: 'none',
  },

  // ---------- base (chain-specific) ----------
  {
    method: 'POST',
    path: '/api/base/save-recording',
    status: 'deprecated',
    group: 'base',
    summary: 'Server gasless recording save (retired — 410 Gone)',
    deprecatedReason: 'Contributor provenance and marketplace license control must share one persistent wallet identity; use the wallet-signed save flow from /sell.',
    auth: 'required',
  },
  {
    method: 'GET',
    path: '/api/base/save-recording',
    status: 'deprecated',
    group: 'base',
    summary: 'Server gasless recording save metadata (retired — 410 Gone)',
    deprecatedReason: 'Contributor provenance and marketplace license control must share one persistent wallet identity; use the wallet-signed save flow from /sell.',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/ipfs/upload',
    status: 'live',
    group: 'recordings',
    summary: 'Pin authenticated contributor audio to IPFS without exposing storage credentials',
    auth: 'required',
    description: 'Server-side Pinata pinning for wallet-signed contributor recording saves. Not a public arbitrary file-upload surface.',
  },

  // ---------- webhooks ----------
  {
    method: 'POST',
    path: '/api/webhooks/alchemy',
    status: 'deprecated',
    group: 'webhooks',
    summary: 'Alchemy webhook receiver (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'The endpoint acknowledged events without signature verification or durable state updates; marketplace reads use the indexer path instead.',
  },

  // ---------- admin ----------
  {
    method: 'POST',
    path: '/api/admin/retry-ipfs',
    status: 'deprecated',
    group: 'admin',
    summary: 'Retry an IPFS upload (retired — 410 Gone)',
    auth: 'admin',
    deprecatedReason: 'Post-response retries could not update issued audio URLs/receipts and removed temporary fallback objects; configure durable IPFS instead of relying on a false retry pipeline.',
  },
  {
    method: 'GET',
    path: '/api/admin/retry-ipfs',
    status: 'deprecated',
    group: 'admin',
    summary: 'Retry an IPFS upload (retired — 410 Gone)',
    auth: 'admin',
    deprecatedReason: 'Post-response retries could not update issued audio URLs/receipts and removed temporary fallback objects; configure durable IPFS instead of relying on a false retry pipeline.',
  },
  {
    method: 'POST',
    path: '/api/admin/rewards/distribute',
    status: 'deprecated',
    group: 'admin',
    summary: 'Distribute mission rewards (retired — 410 Gone)',
    auth: 'admin',
    deprecatedReason: 'Mission rewards are retired; the old endpoint only logged process-local pending rows and did not transfer tokens.',
  },
  {
    method: 'GET',
    path: '/api/admin/rewards/distribute',
    status: 'deprecated',
    group: 'admin',
    summary: 'Get mission reward distribution status (retired — 410 Gone)',
    auth: 'admin',
    deprecatedReason: 'Mission rewards are retired.',
  },
  {
    method: 'GET',
    path: '/api/admin/submissions',
    status: 'deprecated',
    group: 'admin',
    summary: 'List mission submissions (retired — 410 Gone)',
    auth: 'admin',
    deprecatedReason: 'Mission submissions are retired.',
  },
  {
    method: 'POST',
    path: '/api/admin/submissions',
    status: 'deprecated',
    group: 'admin',
    summary: 'Moderate a mission submission (retired — 410 Gone)',
    auth: 'admin',
    deprecatedReason: 'Mission submissions are retired; moderation must be rebuilt around license/consent records.',
  },

  // ---------- tools ----------
  {
    method: 'GET',
    path: '/api/tools/platform-stats',
    status: 'deprecated',
    group: 'tools',
    summary: 'Platform-wide statistics (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'ElevenLabs conversational tools are retired from the focused product.',
  },
  {
    method: 'HEAD',
    path: '/api/tools/platform-stats',
    status: 'deprecated',
    group: 'tools',
    summary: 'Platform stats HEAD (retired — 410 Gone)',
    auth: 'none',
    description: 'Generated by Next.js for force-static routes.',
  },
  {
    method: 'GET',
    path: '/api/tools/blockchain-stats',
    status: 'deprecated',
    group: 'tools',
    summary: 'Blockchain statistics (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'ElevenLabs conversational tools are retired; inspect chain state directly or use focused license APIs.',
  },
  {
    method: 'HEAD',
    path: '/api/tools/blockchain-stats',
    status: 'deprecated',
    group: 'tools',
    summary: 'Blockchain stats HEAD (retired — 410 Gone)',
    auth: 'none',
    description: 'Generated by Next.js for force-static routes.',
  },
  {
    method: 'POST',
    path: '/api/tools/web-search',
    status: 'deprecated',
    group: 'tools',
    summary: 'Web search via Firecrawl (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Firecrawl-backed conversational scraping is outside the focused product.',
  },
  {
    method: 'GET',
    path: '/api/tools/web-search',
    status: 'deprecated',
    group: 'tools',
    summary: 'Web search GET stub (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Firecrawl-backed conversational scraping is outside the focused product.',
  },

  // ---------- analytics ----------
  {
    method: 'GET',
    path: '/api/analytics/hackathon',
    status: 'deprecated',
    group: 'analytics',
    summary: 'Hackathon analytics (retired — 410 Gone)',
    deprecatedReason: 'Process-memory hackathon analytics were not durable production metrics and exposed unnecessary operational detail.',
    auth: 'none',
  },

  // ---------- temp audio ----------
  {
    method: 'GET',
    path: '/api/temp-audio/[id]',
    status: 'deprecated',
    group: 'temp-audio',
    summary: 'Retired process-local temporary audio fallback',
    auth: 'none',
  },

  // ---------- x402 ----------
  {
    method: 'GET',
    path: '/api/x402/health',
    status: 'live',
    group: 'x402',
    summary: 'x402 configuration health check',
    auth: 'none',
  },

  // ---------- system ----------
  {
    method: 'GET',
    path: '/api/health',
    status: 'live',
    group: 'health',
    summary: 'Service health + feature configuration',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/contact',
    status: 'live',
    group: 'system',
    summary: 'Contact form submission',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/errors',
    status: 'live',
    group: 'system',
    summary: 'Client error reporting',
    auth: 'none',
  },
  {
    method: 'GET',
    path: '/api/diag/ai',
    status: 'live',
    group: 'system',
    summary: 'AI provider diagnostics (admin only)',
    auth: 'admin',
  },

  {
    method: 'GET',
    path: '/api/bankr',
    status: 'deprecated',
    group: 'system',
    summary: 'Bankr hackathon integration status (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Hackathon-era operations surface outside the focused voice licensing product.',
  },
  {
    method: 'POST',
    path: '/api/bankr',
    status: 'deprecated',
    group: 'system',
    summary: 'Bankr agent/wallet operations (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Hackathon-era operations surface outside the focused voice licensing product.',
  },
  {
    method: 'POST',
    path: '/api/acp/listener',
    status: 'deprecated',
    group: 'system',
    summary: 'Control ACP listener (retired — 410 Gone)',
    deprecatedReason: 'Long-running autonomous job bidding is outside this serverless focused web API.',
    auth: 'admin',
    description:
      'Wraps getAcpListener() in @voisss/shared/server. Admin auth via ADMIN_API_KEY.',
  },
  {
    method: 'GET',
    path: '/api/acp/listener',
    status: 'deprecated',
    group: 'system',
    summary: 'Get ACP listener status (retired — 410 Gone)',
    deprecatedReason: 'Long-running autonomous job bidding is outside this serverless focused web API.',
    auth: 'admin',
  },
  {
    method: 'GET',
    path: '/api/butler/memory',
    status: 'deprecated',
    group: 'system',
    summary: 'Butler memory read (retired — 410 Gone)',
    deprecatedReason: 'Experimental personalization memory is not required for the focused license-evidence product.',
    auth: 'none',
    description:
      'Query: userId or walletAddress. Retired Arkiv personalization memory surface; returns 410.',
  },
  {
    method: 'POST',
    path: '/api/butler/memory',
    status: 'deprecated',
    group: 'system',
    summary: 'Butler memory actions (retired — 410 Gone)',
    deprecatedReason: 'Experimental personalization memory is not required for the focused license-evidence product.',
    auth: 'optional',
  },
  {
    method: 'GET',
    path: '/api/payments/stripe',
    status: 'deprecated',
    group: 'base',
    summary: 'Fiat credit packs (retired — 410 Gone)',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/payments/stripe',
    status: 'deprecated',
    group: 'base',
    summary: 'Stripe credit checkout (retired — 410 Gone)',
    auth: 'none',
    description:
      'Retired because card-funded credits were backed only by process-local state rather than a durable ledger.',
    deprecatedReason: 'Fiat prepaid credits are retired until durable ledger settlement exists.',
  },
  {
    method: 'POST',
    path: '/api/payments/stripe/webhook',
    status: 'deprecated',
    group: 'webhooks',
    summary: 'Stripe fulfillment webhook (retired — 410 Gone)',
    auth: 'none',
    description:
      'Retired with fiat checkout because it could create off-chain entitlements/credits without verifiable settlement.',
    deprecatedReason: 'Stripe fulfillment is retired.',
  },
  {
    method: 'GET',
    path: '/api/marketplace/voices/[voiceId]',
    status: 'live',
    group: 'marketplace',
    summary: 'Get one voice with rights/provenance metadata',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/marketplace/license/prepare',
    status: 'live',
    group: 'marketplace',
    summary: 'Prepare exact wallet transactions for a contributor license purchase',
    auth: 'none',
    description:
      'Returns exact USDC approval and VoiceLicenseMarket.purchaseLicense calldata. The signer executing purchaseLicense becomes the on-chain licensee.',
  },
  {
    method: 'POST',
    path: '/api/licenses/purchase',
    status: 'deprecated',
    group: 'marketplace',
    summary: 'Fiat license checkout (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Off-chain entitlement did not execute VoiceLicenseMarket or create independently verifiable license state.',
  },
  {
    method: 'GET',
    path: '/api/agents/credits',
    status: 'deprecated',
    group: 'agent',
    summary: 'Inspect experimental prepaid-credit state (retired outside local development — 410 Gone)',
    auth: 'none',
    description: 'Credits are process-memory development state only when explicitly enabled outside production; they are not durable customer balances.',
    deprecatedReason: 'Use x402 payment. Prepaid credits require a durable ledger before they can be a production payment rail.',
  },
  {
    method: 'POST',
    path: '/api/agents/deposit',
    status: 'deprecated',
    group: 'agent',
    summary: 'Ephemeral development credit top-up (retired outside local development — 410 Gone)',
    auth: 'none',
    description: 'Enabled only when VOISSS_ENABLE_DEV_CREDITS=true outside production. No USDC moves; use x402 in real payment flows.',
    deprecatedReason: 'Use x402 payment. Prepaid credits require a durable ledger before they can be a production payment rail.',
  },
  {
    method: 'GET',
    path: '/api/agents/dynamic-wallet',
    status: 'deprecated',
    group: 'agent',
    summary: 'Inspect experimental Dynamic server-wallet configuration (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Server-custody wallet signing is outside the payer-signed x402 trust model and could be abused without wallet-bound authentication.',
    description: 'Status/read endpoint for controlled deployments. Public provisioning/signing is not part of the core product surface.',
  },
  {
    method: 'POST',
    path: '/api/agents/dynamic-wallet',
    status: 'deprecated',
    group: 'agent',
    summary: 'Provision or sign with an experimental Dynamic server wallet (retired — 410 Gone)',
    auth: 'admin',
    deprecatedReason: 'Server-custody wallet signing is outside the payer-signed x402 trust model and could be abused without wallet-bound authentication.',
    description: 'Experimental hosted signing control plane; must be policy-controlled by the operator and is not required for standard x402 generation.',
  },
  {
    method: 'POST',
    path: '/api/marketplace/voice-match',
    status: 'live',
    group: 'marketplace',
    summary: 'Match voices to a creative brief',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/marketplace/voice-match-gpt',
    status: 'deprecated',
    group: 'marketplace',
    summary: 'Public GPT comparison evaluator (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Hackathon benchmarking surface; duplicated production matching cost and is outside the focused product. Use /api/marketplace/voice-match.',
  },
  {
    method: 'GET',
    path: '/api/marketplace/voice-match-gpt',
    status: 'deprecated',
    group: 'marketplace',
    summary: 'Public GPT comparison evaluator (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'Hackathon benchmarking surface; duplicated production matching cost and is outside the focused product. Use /api/marketplace/voice-match.',
  },
  {
    method: 'POST',
    path: '/api/marketplace/match-events',
    status: 'deprecated',
    group: 'marketplace',
    summary: 'Record marketplace match outcome event (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'The endpoint only emitted transient logs and never reweighted matching; collecting briefs for that non-functional loop was misleading.',
  },
  {
    method: 'GET',
    path: '/api/marketplace/match-events',
    status: 'deprecated',
    group: 'marketplace',
    summary: 'Record marketplace match outcome event (retired — 410 Gone)',
    auth: 'none',
    deprecatedReason: 'The endpoint only emitted transient logs and never reweighted matching; collecting briefs for that non-functional loop was misleading.',
  },
  {
    method: 'POST',
    path: '/api/analytics/funnel',
    status: 'live',
    group: 'analytics',
    summary: 'Accept product funnel telemetry events',
    auth: 'none',
  },
  {
    method: 'POST',
    path: '/api/newsletter',
    status: 'live',
    group: 'system',
    summary: 'Subscribe to product updates',
    auth: 'none',
  },
] as const;

// =============================================================================
// Helpers
// =============================================================================

/** All routes marked `live` — the ones we promise to handle. */
export function getLiveRoutes(): readonly RouteDefinition[] {
  return ROUTES.filter((r) => r.status === 'live');
}

/** Routes grouped by their `group` field, for doc navigation. */
export function getRoutesByGroup(): Record<RouteGroup, RouteDefinition[]> {
  const out = {} as Record<RouteGroup, RouteDefinition[]>;
  for (const r of ROUTES) {
    if (!out[r.group]) out[r.group] = [];
    out[r.group].push(r);
  }
  for (const k of Object.keys(out) as RouteGroup[]) {
    out[k].sort((a, b) => a.path.localeCompare(b.path));
  }
  return out;
}

/** Lookup by `method + path` tuple. */
export function findRoute(
  method: HttpMethod,
  path: string
): RouteDefinition | undefined {
  return ROUTES.find((r) => r.method === method && r.path === path);
}

/** Total counts for sanity checks. */
export function getRouteCounts(): {
  total: number;
  live: number;
  planned: number;
  deprecated: number;
  byGroup: Record<string, number>;
} {
  const byGroup: Record<string, number> = {};
  let live = 0;
  let planned = 0;
  let deprecated = 0;
  for (const r of ROUTES) {
    if (r.status === 'live') live++;
    else if (r.status === 'planned') planned++;
    else if (r.status === 'deprecated') deprecated++;
    byGroup[r.group] = (byGroup[r.group] || 0) + 1;
  }
  return { total: ROUTES.length, live, planned, deprecated, byGroup };
}
