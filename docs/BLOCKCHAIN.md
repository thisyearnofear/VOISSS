# VOISSS Blockchain & Payment Notes

## Active chain for the focused web product

| Network | Chain ID | Status |
|---|---:|---|
| Base Mainnet | 8453 | Production target |
| Base Sepolia | 84532 | Development/testing |

Scroll, Starknet, and other hackathon-era chain work are not part of the focused web license-evidence product.

## Relevant contracts and assets

| Contract / asset | Address | Role |
|---|---|---|
| Base USDC | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` | x402 and license-purchase payment asset |
| AgentRegistry v2 | `0xBE857DB4B4bD71a8bf8f50f950eecD7dDe68b85c` | Legacy/on-chain agent registry and credit accounting primitive |
| ReputationRegistry | `0xA09094Cc126166deC8800a7Ada7a3BbDAA32B127` | Legacy/experimental reputation surface |
| VoiceRecords | `0x32bd629fBD5096b37f1cAee011A7E481A09Ac54D` | Recording ownership/provenance records |
| VoiceLicenseMarket | configured by `NEXT_PUBLIC_VOICE_LICENSE_MARKET_ADDRESS` | Contributor license listing/purchase execution |

`$VOISSS` and `$PAPAJAMS` contracts may exist on-chain, but token-tier pricing, token-burn actions, and creator-token rewards are retired from the focused web product.

### Canonical contract verification (2026-12-31)

`0x32bd629fBD5096b37f1cAee011A7E481A09Ac54D` is the canonical VoiceRecords
deployment. It is the only candidate that implements the current 7-argument
`saveRecording(string,string,string,bool,bool,string,uint256)` interface
(selector `ccf9c7bc` present in deployed bytecode). Two stale deployments are
still referenced by old local/server env files and must not be used:

- `0x226f8f5de4b3688B286998355B526bcD6956b339` — older interface, was inlined
  by previous web builds via stale `.env.local` values.
- `0x8D792B81bEd72D7c90156Ce31bE800feDBBAaAd0` — older interface, present in
  the Hetzner backend env.

All three contracts held zero recordings when checked on 2026-12-31
(`getTotalRecordings()` = 0), so standardizing on the canonical deployment
loses no provenance data.

`X402_PAY_TO_ADDRESS` must be a dedicated treasury recipient. It must not be
the AgentRegistry contract: x402 `TransferWithAuthorization` payments are plain
USDC transfers, and USDC sent to AgentRegistry that way is unallocated in the
contract's credit accounting.

## x402 metered generation

The standard paid generation path is exact USDC payment on Base using x402:

1. The client POSTs `/api/agents/vocalize` without payment.
2. The server returns HTTP 402 with exact requirements.
3. The payer signs USDC `TransferWithAuthorization` in its own wallet layer.
4. The client retries with `X-PAYMENT`.
5. The server verifies/settles through the configured facilitator and returns audio plus license evidence when generation succeeds.

Pricing is the public metered rate: 1 smallest-unit USDC (0.000001 USDC) per character, with server-side request caps. Token-tier discounts and hidden hardcoded free-use allowlists are not part of this flow.

Required configuration:

```bash
X402_PAY_TO_ADDRESS=
CDP_API_KEY_ID=
CDP_API_KEY_SECRET=
```

`X402_PAY_TO_ADDRESS` should preferably be a dedicated treasury recipient. Some legacy configuration used the AgentRegistry contract as the x402 sink. Plain USDC transfers to AgentRegistry do **not** credit any agent's internal prepaid balance; they are unallocated funds recoverable by the contract owner. Treat that only as a legacy treasury sink, not a credit-deposit mechanism.

## AgentRegistry credits

The deployed AgentRegistry contract does include credit functions such as registration, deposit, withdrawal, deduction, locking, and confirmation. That contract capability is real, but the current focused web product does not use process-memory prepaid credit balances as a production payment rail.

`/api/agents/credits` is experimental process-memory state, and `/api/agents/deposit` is a local-development escape hatch only when `VOISSS_ENABLE_DEV_CREDITS=true` outside production. Do not market these as durable customer balances.

## VoiceLicenseMarket behavior and limits

`VoiceLicenseMarket` supports contributor-controlled license listing and direct wallet purchase:

- `listVoice(voiceId, price, isExclusive)` creates/updates a listing;
- `purchaseLicense(voiceId)` executes payment and records the purchaser as licensee;
- `hasActiveLicense(voiceId, user)` checks one voice/licensee pair;
- `delistVoice` and price updates are contributor-controlled where implemented.

At purchase time the contract splits license-payment revenue 70% contributor / 30% platform (assuming the configured fee remains 3000 bps). This is **not** automatic per-generation royalty distribution.

Important limitations:

- the contract does not itself prove the listing signer owns the referenced `VoiceRecords` recording;
- the web indexer therefore cross-checks `VoiceRecords` ownership and excludes missing/private/owner-mismatched inventory;
- the current purchase flow does not encode detailed duration, revocation, or full use-scope terms in the contract;
- machine-readable contributor terms in recording metadata and license manifests are the current rights-evidence layer;
- a future contract revision should enforce the recording-owner relationship and richer license terms on-chain.

The supported purchase preparation endpoint is:

```bash
POST /api/marketplace/license/prepare
```

It returns exact calldata for exact-price USDC approval and `purchaseLicense(voiceId)`. The executing wallet becomes the licensee. The retired x402 `POST /api/marketplace/license` activation path did not invoke the contract and must not be treated as license proof.

## VoiceRecords metadata limit

`VoiceRecords` currently has `MAX_METADATA_LENGTH = 2048` and reverts with `StringTooLong` for oversized inline metadata. The web app uses `apps/web/src/lib/recording-metadata.ts` to build compact metadata that preserves load-bearing license terms, trims editorial/verbose analysis when necessary, and throws an actionable client-side error rather than allowing an opaque chain revert.

## Contributor recording saves

Contributor recording saves are wallet-signed. The same persistent wallet signs the VoiceRecords provenance transaction and any optional VoiceLicenseMarket listing, so ownership, license control, dashboard queries, and future revocation management stay aligned.

Browser clients never receive Pinata credentials. Audio is pinned through authenticated `POST /api/ipfs/upload`, after which the wallet signs the on-chain metadata transaction. The retired server-spender gasless endpoint returns 410 because it could not preserve that ownership model.

## Environment pointers

Use `apps/web/env.example` as the canonical web template. Legacy variables for Bankr, Starknet, Firecrawl market scraping, missions/rewards, PapaJams token checks, and public/private-key `NEXT_PUBLIC` fallbacks have been removed intentionally.
