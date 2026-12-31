# @voisss/shared

Shared types, payment primitives, API route metadata, transcript schemas, and license-evidence helpers for the focused VOISSS web product.

## Current scope

- x402 payment client/router types and exact-payment validation helpers
- voice license manifest/receipt schemas and canonical hashing
- marketplace/agent API route registry used by `pnpm check:routes`
- audio/transcript types and provider integration helpers
- small cross-platform storage/database utilities still used by the web app

Retired mission, engagement/referral reward, market-intelligence scraping, Butler memory, autonomous ACP bidding, and temporary-audio modules have been removed or are not exported from the public surface. Do not reintroduce them as core dependencies without a durable product specification.

## Entry points

```typescript
// Browser/server-safe shared surface
import { USDC_ADDRESS, type VoiceLicenseManifest } from '@voisss/shared';

// Server-only surface
import { getInferenceService } from '@voisss/shared/server';

// Deep imports used by the web app
import { getX402Client } from '@voisss/shared/services/payment/x402Client';
import { DEFAULT_VOISSS_TEMPLATES } from '@voisss/shared/types/transcript';
```

## Development

```bash
pnpm build
pnpm test
```

The package is built before web typechecking because `@voisss/shared` exposes compiled `dist/` artifacts to the app workspace.

## License

MIT
