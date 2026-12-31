# VOISSS Agent API

VOISSS is rights-evidenced voice infrastructure for agents and developers. The
consolidated agent surface has four jobs:

1. discover voice inventory;
2. inspect machine-readable rights evidence;
3. pay for metered generation and receive receipts;
4. prepare/verify contributor license purchases on Base.

It is not a blanket commercial-license guarantee. Manifests and receipts state
what is verified, claimed, unverified, or unknown.

Base URL: `https://voisss.famile.xyz`

## Discovery files

| File | Purpose |
|------|---------|
| `/llms.txt` | Compact LLM/agent index |
| `/.well-known/agent.json` | Agent identity/capability card |
| `/.well-known/money-transport-parameters` | x402 payment parameter discovery for metered generation |
| `/api/agents/openapi.json` | Focused OpenAPI subset for the consolidated agent surface |
| `SKILL.md` | Drop-in agent skill at the repository root |

## Inventory discovery

### `GET /api/marketplace/voices`

Query parameters include `language`, `tone`, `licenseType`, `minPrice`,
`maxPrice`, `contributor`, and `limit` (1–500). Each item can include:

- `id` / `contractVoiceId`
- `source` (`platform` for provider catalog inventory; contributor listings otherwise)
- `sampleUrl` when a real sample exists
- license/provenance metadata
- `licenseManifestUrl`

Important distinction:

- Provider catalog voices can support metered generation but are governed by
  provider terms unless explicit contributor/provider evidence is attached.
- Contributor listings are on-chain license inventory. They are not automatically
  generation-capable unless a usable backend/provider voice identity is attached.

### `GET /api/marketplace/voices/{voiceId}`

Returns one voice with the same rights/provenance distinction.

## Rights manifests

### `GET /api/licenses/manifest?voiceId=...`

Returns a `voisss.voice-license-manifest/v1` artifact and canonical SHA-256
`manifestHash`.

Agents should check:

- `rights.permissionModel`
- `rights.status`
- `rights.consent.state`
- `rights.permittedUses`
- `rights.duration`
- `rights.revocation`
- `limitations`
- `provenance`

Interpretation boundary:

- Provider catalog voices default to `permissionModel: provider_terms`.
- Contributor listings default to `status: claimed` unless explicit machine-readable
  `licenseTerms` metadata is attached.
- Empty `permittedUses` means no machine-verified use grant is represented.
- `duration` and `revocation` are unknown unless explicit terms say otherwise.
- Manifests are evidence metadata, not legal advice or ownership proof by themselves.

## Voice generation

### Free preview

```bash
curl -X POST https://voisss.famile.xyz/api/agents/vocalize \
  -H "Content-Type: application/json" \
  -H "User-Agent: YourAgent/1.0" \
  -d '{"text":"Hello from VOISSS.","voiceId":"21m00Tcm4TlvDq8ikWAM","preview":true}' \
  --output voisss-preview.mp3
```

`preview:true` returns ephemeral `audio/mpeg` binary output. Do not parse it as JSON.
`agentAddress` is optional at the wire-schema level but required for paid direct
generation. Use the payer/control wallet. Omit it for unpaid previews. Preview requests are limited to 500 characters and are rate/security
limited by request identity/IP rather than caller-supplied agent identity.

### Paid generation

`POST /api/agents/vocalize` without `preview:true` is metered per character.
Standard traffic uses x402 USDC on Base. Paid generation text is capped at
5,000 characters per request. The request body includes at least:

```json
{
  "text": "Hello world",
  "voiceId": "21m00Tcm4TlvDq8ikWAM",
  "agentAddress": "0xYourPublicWallet"
}
```

Payment flow:

1. POST without `X-PAYMENT`.
2. Read HTTP 402. Responses use x402 v1 shape with `x402Version` and
   `accepts[0]`; a legacy top-level `requirements` mirror can exist for
   compatibility.
3. Sign the USDC `TransferWithAuthorization` in the payer wallet using the exact
   accepted requirements.
4. Retry the same request with the standard x402 `X-PAYMENT` header.
5. VOISSS verifies the authorization before provider generation. It settles
   the authorization only after generation and durable IPFS storage succeed.
   Verification is not settlement and does not move USDC.
6. If settlement or durable storage fails, the output is withheld and the error
   says you have not been charged by VOISSS. Retry with a fresh authorization.
7. Inspect the audio output and `data.license` evidence. Keep the authorization
   nonce: it is the receipt recovery key if the response is lost after settlement.

Example 402 shape:

```json
{
  "x402Version": 1,
  "error": "Payment required",
  "accepts": [
    {
      "scheme": "exact",
      "network": "base",
      "maxAmountRequired": "470",
      "resource": "https://voisss.famile.xyz/api/agents/vocalize",
      "payTo": "0x...",
      "asset": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
    }
  ]
}
```

A successful paid response is JSON. Relevant fields include:

```json
{
  "success": true,
  "data": {
    "recordingId": "voc_...",
    "audioUrl": "https://...",
    "cost": "...",
    "license": {
      "manifestHash": "64 hex chars",
      "manifestUri": "/api/licenses/manifest?voiceId=...",
      "manifest": {},
      "receipt": {}
    }
  }
}
```

Paid generation may also expose `licenseError` if audio generation/payment
succeeded but receipt construction failed. That failure is explicit rather than
silent.

## Generation receipts

Receipts use `voisss.voice-license-receipt/v1`. They bind:

- output audio SHA-256;
- recording id;
- generation backend/model when known;
- payment method and integer smallest-unit USDC `costUnits`;
- payer/payee/transaction hash when available;
- manifest hash and rights snapshot;
- durable-vs-ephemeral storage state.

Retrieve by receipt id:

```bash
curl "https://voisss.famile.xyz/api/licenses/receipts?receiptId=RECEIPT_ID"
```

List recent receipts:

```bash
curl "https://voisss.famile.xyz/api/licenses/receipts?licenseeAddress=0x...&voiceId=VOICE_ID"
```

Recover a settled x402 receipt after a lost response by using the authorization nonce:

```bash
curl "https://voisss.famile.xyz/api/licenses/receipts?paymentNonce=0x..."
```

The optional `Idempotency-Key` header is only a best-effort process-memory replay
cache in serverless deployments. It is not a durable exactly-once guarantee.
`paymentNonce` receipt recovery plus the fact that an EIP-3009 nonce can settle
only once is the stronger operational boundary.

Receipt persistence uses D1 or Postgres when configured. If neither is present,
receipts are process-memory-only and `provenance.storage.status` is `ephemeral`.
Do not claim durable storage without checking the artifact. Audio output storage
is stricter: paid generation returns 503 before x402 settlement when durable IPFS
storage fails rather than charging for a process-local temporary URL.

`payment.costUnits` is integer smallest-unit USDC (6 decimals), not EVM wei.

A generation receipt is evidence of a generation event and rights snapshot. It
is not by itself a broad commercial license or an automatic contributor royalty.

## Contributor license purchase

Only numeric on-chain contributor listings can be licensed through
`VoiceLicenseMarket`. Platform/provider voices cannot be purchased through this path.

### Prepare exact wallet transactions

```bash
curl -X POST https://voisss.famile.xyz/api/marketplace/license/prepare \
  -H "Content-Type: application/json" \
  -d '{"voiceId":"123","licenseeAddress":"0xYourLicensee"}'
```

The response contains exact calldata for:

1. USDC `approve` for the exact listing price;
2. `VoiceLicenseMarket.purchaseLicense(voiceId)`.

Execute them in order from `licenseeAddress` on Base. The signer becomes the
on-chain licensee. If an allowance already covers the exact price, the approval
step can be skipped.

The retired x402 license activation endpoint did not invoke the market contract
and must not be used as proof of license purchase.

### Verify license state

```bash
curl "https://voisss.famile.xyz/api/marketplace/license?licenseeAddress=0xYourLicensee&voiceId=123"
```

Because `VoiceLicenseMarket` does not enumerate every license for an address,
`voiceId` is required.

The contract splits contributor license purchase payment 70/30 at purchase time.
That split is scoped to license purchases; per-use generation is not automatically
a contributor royalty.

## Quotes

### `POST /api/agents/vocalize/quote`

Returns current service cost and available payment methods for a user/service/quantity
request. Treat method availability as dynamic; experimental credit state is local-only
and not a durable customer balance.

## Rate limits and abuse controls

Rate limits depend on registration/verification tier and endpoint. Handle 403/429
responses, honor `Retry-After`, use a descriptive `User-Agent`, and include a stable
`X-Agent-ID` where appropriate.

## Retired surfaces

The following are retired and return 410 Gone or are not part of the focused product:

- missions/themes and mission submissions;
- engagement metrics, achievements, streaks, leaderboards, notifications, referrals, and share tracking;
- token-balance tier lookup, token-burn actions, and PapaJams token checks;
- market-intelligence scraping/streaming, conversational market endpoints, the voice assistant, and ElevenLabs conversational tools;
- Butler memory and ACP listener control in the serverless web API;
- `POST /api/marketplace/license` x402 activation;
- `/api/licenses/purchase` fiat checkout;
- Stripe prepaid credit packs and webhook fulfillment;
- public prepaid-credit inspection/deposit endpoints outside explicit local development;
- ElevenLabs account import;
- marketplace trends/synthesis placeholders;
- transcript share links that target non-existent `/studio` pages;
- process-local temporary-audio playback and the post-response IPFS retry queue.

Legacy endpoints may remain deployed long enough for callers to receive explicit
migration errors, but new integrations should use the core paths above.

## Security rules for agents

- Never request or transmit private keys.
- Sign payment authorizations only inside the user's/agent's wallet layer.
- Read `payTo`, asset, amount, chain, and expiry from the live 402 response.
- Do not cache payment requirements indefinitely.
- Treat `Idempotency-Key` as best-effort only; retain the x402 authorization nonce for receipt recovery.
- Do not infer commercial permission from generation access alone.
- Do not claim automatic per-use contributor royalties unless a future contract/version explicitly implements them.
