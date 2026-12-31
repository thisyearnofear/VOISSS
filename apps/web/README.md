# VOISSS Web App

The focused VOISSS product: rights-evidenced voice infrastructure for agents, developers, and contributors.

## Surfaces

- `/marketplace` — discover provider generation voices and contributor license inventory
- `/generate` — limited free browser previews for provider catalog voices
- `/sell` — contributor recording, attestation, and license-listing preparation
- `/developers` — x402 generation API, license manifests, and receipts

## Development

Node.js 22.18+ is required for the vinext Cloudflare config loader.

```bash
# from repository root
pnpm install
cp apps/web/env.example apps/web/.env.local
pnpm --filter @voisss/shared build
pnpm --filter @voisss/ui build

cd apps/web
pnpm dev:vinext     # production-shaped workerd dev server
```

Legacy Next dev remains available as `pnpm dev`, but vinext is the deployment runtime.

## Verification

```bash
# from repository root
pnpm check:routes
pnpm --filter @voisss/shared build
pnpm --filter @voisss/shared test

cd apps/web
pnpm exec tsc --noEmit
pnpm lint
pnpm build:vinext
pnpm exec vitest run \
  test/license-manifest.test.ts \
  test/license-store.test.ts \
  test/recording-metadata.test.ts \
  test/x402-authorization-lock.test.ts \
  test/listening-room.test.ts \
  test/listening-player.test.ts \
  test/listening-preview.test.ts \
  test/voice-detail.test.ts \
  test/preview-request.test.ts
```

## Current payment and rights posture

- Metered generation uses payer-signed exact x402 USDC payment on Base.
- Token-tier discounts, fiat prepaid credit packs, Dynamic server-custody signing, OWS payment compatibility, autonomous ACP bidding, missions, referrals, and engagement rewards are retired.
- Process-memory credits exist only when `VOISSS_ENABLE_DEV_CREDITS=true` outside production; they are not durable customer balances.
- Provider catalog voices are generation inventory governed by provider terms. Contributor marketplace listings are contributor-claimed license inventory and are not silently generation-enabled.
- Paid generation returns a machine-readable license manifest/receipt binding the output audio hash, model, payment evidence, and rights snapshot. These are evidence artifacts, not blanket commercial licenses.

## Documentation

Start with the root documentation index: [../../README.md](../../README.md). Agent API details are in [../../docs/AGENT_API.md](../../docs/AGENT_API.md). Operational agent instructions are in [AGENTS.md](./AGENTS.md).
