# VOISSS Quickstart

VOISSS is rights-evidenced voice infrastructure for agents, developers, and voice contributors. The focused web product is built around discovery, machine-readable license evidence, x402 metered generation, and contributor license purchases on Base.

Live app: https://voisss.famile.xyz

## Prerequisites

- Node.js 22.18+
- pnpm 8+
- Git

## Setup

```bash
git clone https://github.com/thisyearnofear/VOISSS.git && cd VOISSS
pnpm install
cp apps/web/env.example apps/web/.env.local
```

Build workspace package outputs before building the web app:

```bash
pnpm --filter @voisss/shared build
pnpm --filter @voisss/ui build
```

## Essential environment variables

| Variable | Purpose |
|---|---|
| `ELEVENLABS_API_KEY` | Server-side catalog generation and contributor cloning |
| `X402_PAY_TO_ADDRESS` | Dedicated USDC treasury recipient for exact x402 payment |
| `CDP_API_KEY_ID` / `CDP_API_KEY_SECRET` | CDP facilitator verification/settlement |
| `AUTH_JWT_SECRET` / `AUTH_NONCE_SECRET` | Required production auth secrets |
| `PINATA_API_KEY` / `PINATA_API_SECRET` | Server-only IPFS persistence |
| `NEXT_PUBLIC_VOICE_RECORDS_CONTRACT` | VoiceRecords contract |
| `NEXT_PUBLIC_VOICE_LICENSE_MARKET_ADDRESS` | VoiceLicenseMarket contract, required for contributor purchases |
| `NEXT_PUBLIC_BASE_CHAIN_ID` | `8453` for Base mainnet |

Never expose private keys, Pinata credentials, database URLs, or auth secrets through `NEXT_PUBLIC_*` variables.

## Run

```bash
pnpm dev:web              # legacy Next dev
cd apps/web && pnpm dev:vinext   # vinext/workerd dev matching production runtime
```

Production-shaped build:

```bash
cd apps/web && pnpm build:vinext
```

## Focused verification

From the repository root:

```bash
pnpm check:routes
pnpm --filter @voisss/shared build
pnpm --filter @voisss/ui build
```

From `apps/web`:

```bash
pnpm exec vitest run \
  test/license-manifest.test.ts \
  test/recording-metadata.test.ts \
  test/listening-room.test.ts \
  test/listening-player.test.ts \
  test/listening-preview.test.ts \
  test/voice-detail.test.ts \
  test/preview-request.test.ts
```

Also run web typecheck/build and focused ESLint before committing. `git diff --check` should be clean.

## Core API smoke tests

```bash
# Voice inventory
curl https://voisss.famile.xyz/api/marketplace/voices

# License manifest
curl "https://voisss.famile.xyz/api/licenses/manifest?voiceId=21m00Tcm4TlvDq8ikWAM"

# Free preview — binary audio, not JSON
curl -X POST https://voisss.famile.xyz/api/agents/vocalize \
  -H "Content-Type: application/json" \
  --output preview.mp3 \
  -d '{"text":"Hello","voiceId":"21m00Tcm4TlvDq8ikWAM","preview":true}'
```

Paid generation requires x402 signing. Use [AGENT_API.md](./AGENT_API.md) or the `/developers` page rather than hand-rolling payment authorization.

## Monorepo shape

```text
apps/web/                  focused Next/vinext web app and API
packages/shared/           shared types, pricing, route registry, license schemas
packages/ui/               shared UI primitives
packages/sdk/              SDK work in progress
services/voisss-backend/   production backend for legacy/long-running voice, transform, dubbing, and export routes
apps/mobile-flutter/       archived Voice the Silence experiment
apps/flutter-backend-serverpod/ archived Serverpod backend for that experiment
```

Legacy hackathon surfaces may still exist in history or as explicit 410 compatibility endpoints. The route registry at `packages/shared/src/api/routes.ts` is the canonical machine-readable inventory.

## Documentation map

| Doc | Contents |
|---|---|
| [GETTING_STARTED.md](./GETTING_STARTED.md) | User/contributor/developer entry points |
| [AGENT_API.md](./AGENT_API.md) | Focused agent API, x402, manifests, receipts |
| [BLOCKCHAIN.md](./BLOCKCHAIN.md) | Contract behavior, payment boundaries, treasury caveat |
| [ARKIV_INTEGRATION.md](./ARKIV_INTEGRATION.md) | Experimental Rabdi evidence archiving |
| [MARKET_POSITIONING.md](./MARKET_POSITIONING.md) | Market and acquisition strategy |

## Common issues

| Issue | Fix |
|---|---|
| `CDP API keys required` | Set `CDP_API_KEY_ID` and `CDP_API_KEY_SECRET` |
| `X402_PAY_TO_ADDRESS not set` | Configure a valid dedicated treasury recipient |
| Payment verification fails | Ensure the payer has USDC on Base and uses exact live 402 requirements |
| Marketplace listing unavailable | Configure/deploy `NEXT_PUBLIC_VOICE_LICENSE_MARKET_ADDRESS` |
| Recording metadata revert | Keep compact contributor terms; the app uses the 2048-byte metadata builder |
| IPFS archival fails | Configure server-side `PINATA_API_KEY` and `PINATA_API_SECRET` |
