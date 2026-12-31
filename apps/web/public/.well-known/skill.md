---
name: voisss-rights-evidenced-voice
description: >
  Discover VOISSS voice inventory, inspect machine-readable rights evidence,
  generate metered speech with x402 USDC payment, and prepare/verify contributor
  license purchases on Base. Use when a user or agent needs licensed voice audio,
  voice provenance, license manifests, generation receipts, or marketplace voice licensing.
license: MIT
compatibility: >
  Requires internet access and an x402-compatible wallet/signing client for paid
  generation. Agents should expose only public wallet addresses unless they are
  explicitly signing payment authorizations in their own secure wallet layer.
metadata:
  version: "5.0.0"
  category: "voice-infrastructure"
  provider: "VOISSS"
  blockchain: "Base"
  payment_methods: ["x402", "direct-wallet-license-purchase"]
allowed-tools: "web_request"
---

# VOISSS Rights-Evidenced Voice Skill

## Purpose

Use this skill to work with VOISSS as voice infrastructure rather than as a
generic TTS wrapper:

1. Discover provider catalog voices and contributor license listings.
2. Inspect machine-readable rights/provenance manifests before relying on rights.
3. Generate metered speech and receive license evidence on paid responses.
4. Prepare exact wallet transactions for contributor license purchases.
5. Retrieve generation receipts and verify on-chain license state.

**Security:** never ask for or transmit a user's private key. x402 signatures
must be produced inside the agent/user's own wallet layer.

## Base URL

Production: `https://voisss.famile.xyz`

## Core workflow

### 1. Discover voices

```bash
curl -s "https://voisss.famile.xyz/api/marketplace/voices?limit=20"
```

Each item includes `source`, sample/provenance metadata, pricing fields, and
`licenseManifestUrl`.

Important distinction:

- `source: "platform"` means provider catalog inventory governed by provider terms.
- non-platform contributor listings are license inventory on Base. A listing is
  not automatically generation-capable unless a usable backend/provider voice
  identity is attached.

### 2. Inspect rights before use

```bash
curl -s "https://voisss.famile.xyz/api/licenses/manifest?voiceId=VOICE_ID"
```

Check at least:

- `rights.permissionModel`
- `rights.status`
- `rights.consent.state`
- `rights.permittedUses`
- `rights.duration`
- `rights.revocation`
- `limitations`

Interpretation boundary:

- `provider_terms` means VOISSS has not independently verified provider consent
  or commercial-use scope.
- `claimed` means contributor/marketplace provenance exists but full signed
  license terms are not machine-verified yet.
- Empty `permittedUses` means no machine-verified use grant is represented.
- A manifest is evidence metadata, not legal advice or proof of ownership by itself.

### 3. Preview generation for free

```bash
curl -s -X POST "https://voisss.famile.xyz/api/agents/vocalize" \
  -H "Content-Type: application/json" \
  -H "User-Agent: YourAgent/1.0" \
  -d '{"text":"Hello from VOISSS.","voiceId":"21m00Tcm4TlvDq8ikWAM","preview":true}' \
  --output voisss-preview.mp3
```

`preview:true` returns ephemeral `audio/mpeg` binary output, not JSON. Do not
parse the body as JSON.

### 4. Paid generation with x402

1. POST `/api/agents/vocalize` with `{ text, voiceId, agentAddress }` and no
   payment header. `agentAddress` is optional at the wire-schema level but required
   for paid direct generation; use the payer/control wallet. Omit it for unpaid
   previews.
2. Read HTTP 402. Current responses use x402 v1 shape with `x402Version` and
   `accepts[0]`; a legacy top-level `requirements` mirror may also be present.
3. Sign the USDC `TransferWithAuthorization` in the payer wallet using the
   exact accepted requirements.
4. Retry the same request with the standard x402 `X-PAYMENT` header.
5. VOISSS verifies before provider generation and settles only after generation
   plus durable IPFS storage succeed. Verification is not settlement; failed
   storage/settlement withholds output before charging.
6. On success, inspect `data.license` as well as the audio output.

Paid JSON responses can include:

- `data.license.manifest` / `manifestHash` / `manifestUri`
- `data.license.receipt`
- `license.receipt.provenance.receiptHash`
- `license.receipt.provenance.receiptUri`
- `license.receipt.provenance.storage`

`payment.costUnits` is integer smallest-unit USDC (6 decimals), not EVM wei.
Receipt storage may be `durable` or explicitly `ephemeral`/`failed`; do not
assume persistence without checking.

A generation receipt is evidence of the generation event, output hash, payment,
model/backend, and rights snapshot. It is not by itself a broad commercial license.

### 5. Retrieve receipts independently

```bash
curl -s "https://voisss.famile.xyz/api/licenses/receipts?receiptId=RECEIPT_ID"
curl -s "https://voisss.famile.xyz/api/licenses/receipts?licenseeAddress=0x...&voiceId=VOICE_ID"
curl -s "https://voisss.famile.xyz/api/licenses/receipts?paymentNonce=0x..."
```

`paymentNonce` is the authorization nonce from the x402 payment payload. Keep it:
if the response is lost after settlement, it is the recovery path for the settled
receipt. `Idempotency-Key` replay is only best-effort process memory in serverless
deployments, not an exactly-once guarantee.

### 6. Prepare and execute a contributor license purchase

Only numeric on-chain contributor listings can be licensed through
`VoiceLicenseMarket`. Platform/provider voices cannot be purchased this way.

```bash
curl -s -X POST "https://voisss.famile.xyz/api/marketplace/license/prepare" \
  -H "Content-Type: application/json" \
  -d '{"voiceId":"123","licenseeAddress":"0xYourLicensee"}'
```

The response returns exact transactions:

1. `approve_usdc` on Base USDC for the exact listing price.
2. `purchase_license` on `VoiceLicenseMarket`.

Execute them in order from `licenseeAddress`. The transaction signer becomes
the on-chain licensee. Do not send a plain x402 transfer and call it a license:
that retired flow did not invoke the market contract.

Then verify state:

```bash
curl -s "https://voisss.famile.xyz/api/marketplace/license?licenseeAddress=0xYourLicensee&voiceId=123"
```

The marketplace contract splits contributor license purchase payment 70/30 at
purchase time. That split does **not** automatically apply to metered generation.

## Retired surfaces

Do not use or advertise these as active product paths:

- `/api/missions*` and `/api/agents/themes*` — 410 Gone
- `/api/agents/submit` and `/api/agents/generate-and-submit` — mission flow retired
- `POST /api/marketplace/license` x402 activation — 410 Gone
- `/api/licenses/purchase` fiat checkout — 410 Gone
- Stripe prepaid credit packs/webhook — retired
- ElevenLabs account import — 410 Gone

## Discovery files

- `/llms.txt`
- `/.well-known/agent.json`
- `/.well-known/money-transport-parameters`
- `/api/agents/openapi.json` — focused OpenAPI subset for the consolidated agent surface

## Practical cautions

- Read the live 402 response each time instead of caching payment requirements indefinitely.
- Paid output is withheld before settlement if durable IPFS storage or settlement fails; do not treat temporary process-local audio as paid provenance.
- Keep paid generation text within the 5,000-character per-request cap; free previews are limited to 500 characters.
- Treat sample playback and preview generation as separate capabilities from contributor license ownership.
- Do not infer commercial permission from the mere ability to generate audio.
- Do not claim automatic per-use contributor royalties unless a future contract/version explicitly implements them.
