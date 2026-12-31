# VOISSS

[![Base](https://img.shields.io/badge/Base-Mainnet-blue)](https://basescan.org/)
[![Next.js](https://img.shields.io/badge/Next.js-15.5.24-black)](https://nextjs.org/)
[![License](https://img.shields.io/badge/License-MIT-green)](./LICENSE)

**VOISSS is rights-evidenced voice infrastructure for agents, developers, and voice contributors.**

The focused product has four surfaces:

1. **Discover** (`/marketplace`) — browse generation-capable provider catalog voices and contributor license inventory with explicit rights status.
2. **Workspace** (`/generate`) — try provider voices on your own script with a limited free browser preview.
3. **Contributors** (`/sell`) — record original audio, attest ownership/control and permitted-use scope, and prepare contributor license inventory.
4. **Developers** (`/developers`) — use the x402-paid generation API, machine-readable license manifests, and generation receipts.

Live app: https://voisss.famile.xyz

## What VOISSS is — and is not

VOISSS is not trying to be another raw TTS clone. The product thesis is that generation is commoditizing while **rights-clean voice inventory, provenance, licensing scope, and audit evidence** remain scarce.

Current honesty boundaries:

- Provider catalog voices are generation inventory governed by provider terms. VOISSS does not claim independent contributor consent verification for them.
- Contributor listings are contributor-claimed unless explicit machine-readable license terms are attached.
- License manifests and generation receipts are evidence artifacts, not blanket commercial licenses.
- `VoiceLicenseMarket` splits **license-purchase payments** 70% contributor / 30% platform at purchase time only. It is not an automatic per-generation royalty system.
- Workspace generation intentionally supports provider catalog voices only. A contributor marketplace listing is not silently cloneable or generation-capable unless an explicit backend voice identity and rights terms are attached.
- C2PA watermarking/provenance signing is not implemented yet.

## Quick start

```bash
git clone https://github.com/thisyearnofear/VOISSS.git && cd VOISSS
# Node.js 22.18+ is required for the vinext Cloudflare config loader.
pnpm install
cp apps/web/env.example apps/web/.env.local
pnpm --filter @voisss/shared build
pnpm --filter @voisss/ui build
pnpm dev:web
```

Production-shaped web build:

```bash
cd apps/web
pnpm build:vinext
```

Focused checks:

```bash
pnpm check:routes
cd apps/web
pnpm exec vitest run \
  test/license-manifest.test.ts \
  test/recording-metadata.test.ts \
  test/license-store.test.ts \
  test/x402-authorization-lock.test.ts \
  test/listening-room.test.ts \
  test/listening-player.test.ts \
  test/listening-preview.test.ts \
  test/voice-detail.test.ts \
  test/preview-request.test.ts
```

## Core API

| Endpoint | Purpose |
|---|---|
| `GET /api/marketplace/voices` | Discover provider catalog voices and valid contributor license listings |
| `GET /api/licenses/manifest?voiceId=...` | Inspect machine-readable rights/provenance metadata |
| `POST /api/agents/vocalize` | Generate metered speech; paid responses include license evidence |
| `POST /api/agents/vocalize/quote` | Quote metered generation |
| `POST /api/marketplace/license/prepare` | Prepare exact USDC approval + `VoiceLicenseMarket.purchaseLicense` calldata |
| `GET /api/marketplace/license` | Verify one licensee/voice pair from the live contract |
| `GET /api/licenses/receipts` | Retrieve generation receipts by receipt, licensee, or voice |
| `GET /api/agents/openapi.json` | Focused machine-readable API specification |

Agent discovery files are exposed at `/llms.txt`, `/.well-known/agent.json`, and `/.well-known/money-transport-parameters`.

### Preview and payment behavior

- Free previews use `preview:true`, are capped at 500 characters server-side, and return `audio/mpeg` rather than JSON.
- Preview requests must not supply a caller-controlled `agentAddress` for identity; the server uses request identity/IP for abuse controls.
- Paid generation uses x402 exact USDC payment on Base at the public metered rate. Token-tier discounts, hidden hardcoded free-use allowlists, fiat prepaid credit packs, and process-memory production credits are not part of the core product.
- Process-memory credits still exist only when `VOISSS_ENABLE_DEV_CREDITS=true` outside production. They are not durable customer balances.

## Contributor licensing flow

The contributor studio now captures a narrow attestation instead of implying broad rights:

- the contributor must affirm that they own/control the voice;
- at least one permitted use must be selected;
- only the `original` recording version is eligible for marketplace listing in this flow;
- AI-transformed and dubbed versions remain provenance/derivative artifacts, not automatic license inventory;
- compact license metadata is fitted to the current `VoiceRecords` 2048-byte inline metadata limit instead of causing opaque contract reverts;
- marketplace listings are surfaced only when the listing contributor matches the `VoiceRecords` owner for the referenced recording.

The current `VoiceLicenseMarket` contract does **not** itself verify ownership of the referenced `VoiceRecords` ID. The indexer therefore excludes missing, private, or owner-mismatched inventory rather than selling squatted listings. A future contract revision should enforce this relationship on-chain.

## Contracts and payment configuration

| Contract / asset | Address |
|---|---|
| Base USDC | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` |
| AgentRegistry v2 | `0xBE857DB4B4bD71a8bf8f50f950eecD7dDe68b85c` |
| ReputationRegistry | `0xA09094Cc126166deC8800a7Ada7a3BbDAA32B127` |
| VoiceRecords | `0x32bd629fBD5096b37f1cAee011A7E481A09Ac54D` |
| VoiceLicenseMarket | configured through `NEXT_PUBLIC_VOICE_LICENSE_MARKET_ADDRESS`; deploy/configure before enabling contributor purchases |

`X402_PAY_TO_ADDRESS` should ideally be a dedicated treasury recipient. Some legacy configuration used the AgentRegistry contract as the x402 sink. Plain USDC transfers to that contract do **not** credit any agent's internal prepaid balance; they are unallocated funds recoverable by the contract owner. Treat that as a legacy treasury sink, not a credit-deposit mechanism, and prefer a dedicated treasury address for new deployment configuration.

## Retired or non-core surfaces

The consolidated product explicitly retires or deprecates hackathon-era surfaces that were misleading, broken, or outside the license-evidence thesis, including:

- missions, themes, mission submissions, and engagement rewards;
- referral/share-link growth loops backed by nonexistent `/recording` or `/studio` routes;
- x402 license activation (plain transfers cannot call `purchaseLicense`);
- fiat license checkout and Stripe prepaid credit packs;
- ElevenLabs account import as proof of sublicensing rights;
- marketplace synthesis/trends placeholders;
- process-local temporary-audio fallback and post-response IPFS retry queues;
- Bankr and unrelated hackathon operations surfaces;
- the archived Expo/Scroll mobile prototype and Flutter/Serverpod experiments as supported product surfaces.

Some implementation files remain as explicit 410 compatibility endpoints so old agents receive migration errors instead of silent failure. The route registry in `packages/shared/src/api/routes.ts` is the source of truth and is checked with `pnpm check:routes`.

## Documentation

| Doc | Contents |
|-----|----------|
| [GETTING_STARTED.md](./docs/GETTING_STARTED.md) | Product and API integration quickstart |
| [QUICKSTART.md](./docs/QUICKSTART.md) | Local development setup and operational commands |
| [AGENT_API.md](./docs/AGENT_API.md) | Focused agent API, x402 flow, license manifests, receipts |
| [BLOCKCHAIN.md](./docs/BLOCKCHAIN.md) | Contract inventory and payment notes |
| [MARKET_POSITIONING.md](./docs/MARKET_POSITIONING.md) | Industry landscape, acquisition logic, consumer/business trends, 90-day strategy |
| [XLAYER_POST_QUANTUM_SEASON.md](./docs/XLAYER_POST_QUANTUM_SEASON.md) | Backup assessment for PQ-signed voice-consent/licensing receipts |
| [ARKIV_INTEGRATION.md](./docs/ARKIV_INTEGRATION.md) | Arkiv insight/human-likeness assessment evidence layer |

Historical hackathon, retired-experiment, and superseded design documents are consolidated in [docs/history](./docs/history/README.md). The README surfaces above describe the current focused product and are authoritative when they conflict with historical documents.

## Related experiment: Voice the Silence

`apps/mobile` is an archived Expo/Scroll prototype and is not a supported product surface. Voice the Silence is a separate archived Flutter/Serverpod experiment in `apps/mobile-flutter` and `apps/flutter-backend-serverpod` (historical plan: [docs/history/VOICE_THE_SILENCE.md](./docs/history/VOICE_THE_SILENCE.md)). Neither is the core web marketplace flow. Any future contributor supply from those experiments must use explicit opt-in consent and machine-readable license terms before becoming VOISSS license inventory.

## Tech stack

- Next.js/React web app, deployed through vinext/Cloudflare Workers
- Base mainnet, Solidity, USDC, x402
- ElevenLabs generation backend
- IPFS/Pinata for durable contributor/generation audio artifacts; contributor clone reference audio is evidence-hashed rather than publicly pinned
- D1/Postgres for license receipt retrieval, with explicit ephemeral fallback in development
- Arkiv Rabdi testnet for experimental insight/human-likeness assessment evidence

## License

MIT — see [LICENSE](./LICENSE)
