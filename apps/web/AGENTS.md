# VOISSS Web App - Agent Instructions

## Quick Reference

```bash
# Development — Node.js 22.18+ required (cloudflare.config.ts loader)
pnpm dev:vinext       # vinext/Vite dev on http://localhost:3001 (matches prod runtime)
pnpm dev              # Legacy Next.js dev on http://localhost:4445

# Build & Verify
pnpm build:vinext     # Production build (what ships to Workers)
pnpm build            # Legacy Next build with type checking
pnpm lint             # ESLint

# Production deploy (Cloudflare Workers via vinext)
pnpm deploy:vinext    # Builds + deploys to https://voisss-web.snapflip.workers.dev

# Smart Contracts
pnpm deploy:base-sepolia   # Deploy to Base Sepolia
```

## Deployment (production)

Live at **https://voisss.famile.xyz**. nginx on the Hetzner box (`snel-bot`)
path-splits traffic: backend routes (`/api/voices`, `/api/transform`,
`/api/request|complete|start`, `/api/dubbing/*`, `/api/export/*`,
`/api/user/<0x…>`, `/api/<x>/status`, `/health`, `/exports/*`) go to
`voisss-backend` on `127.0.0.1:5577`; everything else proxies to the
`voisss-web` Cloudflare Worker. Config: `/etc/nginx/sites-available/voisss`
on snel-bot (backup: `voisss.bak-20261014-precf`).

- Production Cloudflare account: `thepapajams@gmail.com`
  (`e429caf3be440af059feb2955ea660cf`). Do not deploy while Wrangler OAuth is
  logged into another account; a same-named empty Worker can be created in the
  wrong account. Preferred local agent/CI auth is an account-owned
  `CLOUDFLARE_API_TOKEN` in gitignored `apps/web/.env.local`, scoped to the
  `voisss-web` Worker. The token created as
  `voisss-workers-deploy-devin-2026-12` expires on 2027-03-31; rotate it before
  then and never commit the token value.
- Worker config: `cloudflare.config.ts` (deployed via `pnpm deploy:vinext`
  / `vinext-cloudflare deploy`, which uses the `cf` CLI).
- Secrets: `npx wrangler secret put <NAME> --name voisss-web`. **Caveat:**
  `wrangler secret put` creates a worker version that may resurrect stale
  code — always run `pnpm deploy:vinext` after changing secrets.
- Lead storage (`/api/newsletter`, `/api/contact`): D1 database
  `voisss-leads` bound as `env.DB` (schema:
  `scripts/migrations/003_leads_d1.sql`). Outside Workers, the routes fall
  back to Postgres via `DATABASE_URL`
  (`scripts/migrations/002_contact_newsletter.sql`).
- License receipt storage (`/api/licenses/receipts`, plus receipts emitted by
  `/api/agents/vocalize`): reuses the same `env.DB` D1 binding when present,
  otherwise Postgres via `DATABASE_URL`; schema/reference migration:
  `scripts/migrations/004_license_receipts.sql` (`cd apps/web && pnpm exec
  wrangler d1 execute voisss-leads --remote
  --file=../../scripts/migrations/004_license_receipts.sql`). The schema stores
  the x402 `payment_nonce` so a payer can recover a settled receipt after a lost
  response. The store also creates its table/columns lazily for local/dev
  resilience. If neither backing store exists, receipts are process-memory-only
  and the artifact says `storage.status: "ephemeral"`.
- `NEXT_PUBLIC_*` values are inlined at build time — set them in
  `.env.local` or the build env before deploying; runtime secrets won't
  change bundled output.
- Local dev (`pnpm dev:vinext`) runs in workerd via the Cloudflare Vite
  plugin — the D1 binding is emulated locally (`.cloudflare/state/`). If
  lead tables are missing locally, apply the schema to the sqlite file
  under `.cloudflare/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite`.
- `pnpm build`/`pnpm dev` (legacy Next) still work but clean `.next`
  first — vinext also writes `.next/types/` and the typegen formats clash.

## Architecture

```
apps/web/
├── src/
│   ├── app/              # App Router (Next.js 15, deployed via vinext/Vite)
│   │   ├── api/          # API routes
│   │   │   ├── agents/   # External agent integration
│   │   │   ├── arkiv/    # Arkiv Rabdi Testnet data layer
│   │   │   ├── elevenlabs/
│   │   │   ├── missions/  # retired compatibility endpoints (410)
│   │   │   └── tools/    # Webhook tools for ElevenLabs agent
│   │   └── (pages)/      # UI pages
│   ├── components/       # React components
│   │   └── RecordingStudio/   # contributor recording/listing flow
│   ├── hooks/            # React hooks
│   ├── lib/              # Utilities (rate-limit, studio-db, etc.)
│   │   ├── arkiv-service.ts   # Wallet client for Arkiv writes
│   │   └── arkiv-query.ts     # Public client for Arkiv reads
│   ├── services/         # Client-side services
│   │   └── arkivService.ts    # Client API wrappers
│   └── store/            # Zustand stores
├── contracts/            # Solidity contracts
└── public/
    └── .well-known/      # Agent discovery (ai-plugin.json)
```

### Worker-compatible shared imports

Do not import `@voisss/shared/server` into Worker routes unless the entire server barrel is known to be workerd-compatible. The barrel re-exports database modules whose `pg` dependency can crash Worker module evaluation before request handling. Deep-import focused modules instead (for example `@voisss/shared/services/server-initialization` or `@voisss/shared/services/ai`). After changing these imports, validate with `pnpm build:vinext` and `pnpm start:vinext`; affected routes should return controlled responses rather than failing module evaluation with Cloudflare error 1101.

### Agent protocol posture

VOISSS exposes machine discovery (`/llms.txt`, `/.well-known/agent.json`,
`/.well-known/money-transport-parameters`, and `/api/agents/openapi.json`) plus
the focused agent API. ACP autonomous job bidding, Butler memory,
market-intelligence scraping, missions, referrals, engagement rewards, and
token-gated pricing are retired web surfaces and now return explicit 410
responses. Standard generation is payer-signed exact x402 USDC on Base. OWS
compatibility and Dynamic server-custody wallet signing are retired.

### External Agent API

The app exposes APIs for AI agents (OpenClaw, etc.) to interact programmatically:

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/.well-known/ai-plugin.json` | GET | Agent discovery manifest |
| `/api/agents/openapi.json` | GET | OpenAPI 3.0 specification |
| `/api/agents/vocalize` | POST/GET | Generate AI voice from text; paid responses include license manifest/receipt evidence |
| `/api/agents/vocalize/quote` | POST | Quote metered generation before payment |
| `/api/marketplace/voices` | GET | Discover provider catalog voices and contributor license listings |
| `/api/licenses/manifest` | GET | Machine-readable voice license manifest |
| `/api/licenses/receipts` | GET | Retrieve/list generation license receipts |
| `/api/marketplace/license/prepare` | POST | Prepare exact wallet transactions for contributor license purchase |
| `/api/marketplace/license` | GET | Verify one licensee/voice license from VoiceLicenseMarket |

Retired compatibility endpoints include `/api/agents/themes`, `/api/agents/submit`,
`/api/missions*`, `/api/engagement`, `/api/referral/*`, token-balance/burn checks,
market-intelligence/conversational-market scraping, the conversational voice assistant and ElevenLabs tools, public prepaid-credit endpoints, Butler memory, ACP listener control,
x402 license activation, fiat license checkout, Stripe credit packs, marketplace trends,
and ElevenLabs account import. They should return explicit 410-style migration errors
rather than being treated as active product surfaces. The typed registry in
`packages/shared/src/api/routes.ts` is the source of truth; run `pnpm check:routes`
after changing API files.

### Payment Methods
1. **x402 micropayments** — standard metered generation payment on Base (USDC), using the public per-character rate with no token-tier or hidden-address discounts.
2. **Direct wallet license purchase** — contributor licenses execute `VoiceLicenseMarket` on Base; license purchase payments split 70/30 at purchase time only.
3. **Retired compatibility rails** — OWS multi-chain payment compatibility and Dynamic server-custody signing are retired and must not be reintroduced as normal generation payment paths.

`X402_PAY_TO_ADDRESS` should be a dedicated treasury recipient. Do not treat plain USDC transfers to the AgentRegistry contract as prepaid credit deposits; those funds are unallocated from the contract's accounting perspective.

Process-memory prepaid credits are an explicit development escape hatch only. They are not durable customer balances and must not be enabled or marketed in production.

Paid vocalize verifies x402 before provider generation and settles only after generation plus durable IPFS storage succeed. Process-local temporary-audio fallback is retired: if durable storage fails, the route returns 503 before settlement rather than charging for an ephemeral URL. `Idempotency-Key` replay and the concurrent authorization lock are best-effort process memory only; `paymentNonce` receipt lookup is the recovery path. Concurrent duplicate prevention is not globally atomic across serverless isolates until a durable attempt ledger exists.

Auth nonces are server-sealed (HMAC), domain/chain-bound, and expire after five minutes, but they are not a durable single-use ledger: a captured signature+nonce pair can be replayed within the expiry window. That is consistent with the session model (the issued session is itself a one-hour bearer token); a durable single-use nonce store is future hardening, not a current claim.

## Code Conventions

### API Routes
- Use Zod schemas from `@voisss/shared` for validation
- Return `{ success: boolean, data?: T, error?: string }`
- Apply rate limiting via `@/lib/rate-limit`
- Handle Zod errors with descriptive messages

### Types
- Shared request/payment types live in `packages/shared/src/types.ts`.
- License manifest/receipt types and canonical hashing live in `packages/shared/src/types/license.ts`.
- Retired mission/social-fi modules have been removed from `packages/shared`; do not reintroduce them as core product dependencies.

### Imports
```typescript
// Shared license helpers/types
import { buildVoiceLicenseManifest } from "@/lib/voice-license";
import type { VoiceLicenseManifest } from "@voisss/shared";

// Rate limiting
import { rateLimiters, getIdentifier } from "@/lib/rate-limit";
```

## Environment Variables

Use `apps/web/env.example` as the canonical template. Important values:

```bash
# Core generation
ELEVENLABS_API_KEY=
X402_PAY_TO_ADDRESS=          # dedicated treasury recipient for exact x402 payment
CDP_API_KEY_ID=               # Coinbase Developer Platform API key ID
CDP_API_KEY_SECRET=           # Coinbase Developer Platform API key secret

# Required in production auth
AUTH_JWT_SECRET=
AUTH_NONCE_SECRET=
# Optional first-party fallback when the upstream Host header differs from
# the browser origin; see env.example. Auth messages are bound to the Host
# header domain plus this value, and must specify Chain ID 8453.
AUTH_CANONICAL_DOMAIN=voisss.famile.xyz

# Contributor recording saves / IPFS persistence
PINATA_API_KEY=               # server-only; never NEXT_PUBLIC
PINATA_API_SECRET=            # server-only; never NEXT_PUBLIC

# Chain/contracts
NEXT_PUBLIC_BASE_CHAIN_ID=8453
NEXT_PUBLIC_BASE_RPC_URL=https://mainnet.base.org
NEXT_PUBLIC_VOICE_RECORDS_CONTRACT=0x32bd629fBD5096b37f1cAee011A7E481A09Ac54D
NEXT_PUBLIC_VOICE_LICENSE_MARKET_ADDRESS=

# Optional
ARKIV_PRIVATE_KEY=            # Arkiv Rabdi evidence experiments, server-only; writer needs testnet tGLM
ARKIV_ACCESS_KEY=             # optional Arkiv RPC access key; empty uses public rate-limited RPC
ADMIN_API_KEY=
VOISSS_ENABLE_DEV_CREDITS=false # local-only process-memory credits escape hatch
```

Never read secrets through `NEXT_PUBLIC_*` fallbacks. Anything with that prefix is bundled into client JavaScript.

## Key Integrations

- **ElevenLabs**: Voice generation and transformation
- **Base**: Wallet-signed contributor provenance and license transactions
- **IPFS/Pinata**: Decentralized audio storage
- **x402**: Micropayments on Base (USDC) via Coinbase CDP Facilitator
- **Arkiv Rabdi Testnet**: Decentralized data layer for voice insights and human-likeness assessment evidence (chain ID 7794095)

## Testing Agent Endpoints

```bash
# Browse voice inventory
curl https://voisss.famile.xyz/api/marketplace/voices

# Inspect one license manifest
curl "https://voisss.famile.xyz/api/licenses/manifest?voiceId=21m00Tcm4TlvDq8ikWAM"

# Quote metered generation
curl -X POST https://voisss.famile.xyz/api/agents/vocalize/quote \
  -H "Content-Type: application/json" \
  -d '{"text":"Hello","voiceId":"21m00Tcm4TlvDq8ikWAM"}'

# Free preview: returns audio/mpeg, not JSON; do not send agentAddress
curl -X POST https://voisss.famile.xyz/api/agents/vocalize \
  -H "Content-Type: application/json" \
  --output preview.mp3 \
  -d '{"text":"Hello","voiceId":"21m00Tcm4TlvDq8ikWAM","preview":true}'

# Paid generation requires x402 payment. Use the x402-fetch example on /developers.
```

## Local build prerequisites and Listening Room checks

On a fresh checkout, build workspace package outputs before running the web production build. Both packages expose their types and entry points from `dist/`.

From the repository root:

```bash
pnpm --filter @voisss/shared build
pnpm --filter @voisss/ui build
pnpm --filter @voisss/web build
```

From `apps/web`, run the focused Listening Room tests:

```bash
pnpm exec vitest run test/license-manifest.test.ts test/recording-metadata.test.ts test/x402-authorization-lock.test.ts test/listening-room.test.ts test/listening-player.test.ts test/listening-preview.test.ts test/voice-detail.test.ts test/preview-request.test.ts
```

## UI conventions (Listening Room system)

The product's visual system lives in `src/styles/tokens.css` (values) and
`src/styles/listening-room.css` (`lr-*` classes). `tailwind.config.ts` binds the
tokens as `lr-*` utilities (`bg-lr-paper`, `text-lr-muted`, `border-lr-line`,
`rounded-lr`, `p-lr-md`, `ease-lr`, `duration-lr`).

- No new hardcoded hex colors in components — use tokens or `var(--lr-*)`.
- Compose screens from `src/components/ui` primitives: `Disclosure`
  (`variant="section" | "inline"`), `Chip`, `Badge`, `Notice`, `Button`.
  Links styled as buttons keep raw classes (`className="lr-btn lr-btn-ghost"`).
- Progressive disclosure tiers: tier 0 = the page's one task + one primary
  action, always visible; tier 1 = explanations/fit/provenance inside
  `Disclosure`; tier 2 = payment config, contracts, benchmarks — separate
  route or modal. Nothing tier-2 renders above tier-0 content.
- Give related disclosures the same `name` attribute for exclusive accordion
  behavior; give them `id`s for deep-linking (browsers auto-open hash targets).
- All audio goes through the shared Listening Room player
  (`contexts/ListeningRoomContext`) — never a second `<audio>` element or
  `new Audio()`. Sample previews (`VoiceCard`, `LicensePurchaseModal`) use
  `sample:${voiceId}` tracks; synthesized results (`useVoicePreview`,
  `QuickVoicePreview`) use `generation:*` tracks. The player's own
  `createAudio` factory in `lib/listening-player.ts` is the single exception —
  plus `components/dubbing/AudioComparison`, which needs two *simultaneous*
  elements for original-vs-dubbed A/B (incl. "play together" sync); it stays
  token-styled inside the legacy inset.
- CI enforces this plus token hygiene on migrated surfaces
  (`ci-web.yml` → "Listening Room token hygiene", warn-only until the legacy
  mass migrates): no hardcoded hex and no second audio path outside the
  canonical sources (`tokens.css`, tailwind bindings, theme source).
- Listening Room routes are declared in `components/listening/ListeningShell.tsx`
  (`isListeningRoute`) — add new LR pages there so they get the shell chrome,
  shared player bar, and cross-page playback continuity. Current surfaces:
  `/`, `/marketplace`, `/marketplace/voices/[voiceId]`, `/generate` (dark),
  `/sell` + `/sell/dashboard` (contributor flow), `/developers`,
  `/benchmarks` only as a retirement notice; do not treat it as a current product surface or reintroduce model-comparison links.
- Free browser previews (3 per browser) go through `hooks/useVoicePreview` —
  the request lifecycle, allowance, and result track live there; surfaces
  supply the voice, a script field, and the CTA. Adopted by `/generate`, the
  voice listening room, and `/developers`. `generate` passes `archetype` +
  mascot/telemetry callbacks (`onStart`/`onVocalized`/`onError`) and calls
  `cancel()` on voice/param switches.
- Legacy components that haven't been migrated sit inside `.lr-legacy-inset`
  (dark panel) and, when secondary, behind a `Disclosure` — wrap, don't rewrite.
- Interactive targets stay ≥44px; every animated element needs a
  `prefers-reduced-motion` fallback.
- `src/app/dev/primitives` renders a dev-only catalog of primitives in both
  themes — update it when adding or changing a primitive.
