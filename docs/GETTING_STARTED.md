# Getting Started with VOISSS

VOISSS is rights-evidenced voice infrastructure for agents, developers, and voice contributors. The focused product surfaces are Discover (`/marketplace`), Workspace (`/generate`), Contributors (`/sell`), and Developers (`/developers`).

Live app: https://voisss.famile.xyz

---

## For agent and application developers

### 1. Listen before integrating

Browse https://voisss.famile.xyz/marketplace and inspect voice samples. Catalog samples are free and do not require an account.

### 2. Inspect rights evidence

```bash
curl "https://voisss.famile.xyz/api/licenses/manifest?voiceId=21m00Tcm4TlvDq8ikWAM"
```

Check `rights.permissionModel`, `rights.status`, `rights.consent.state`, `rights.permittedUses`, `rights.duration`, `rights.revocation`, and `limitations` before relying on rights. Provider catalog voices are provider-terms inventory; contributor listings are contributor-claimed unless explicit machine-readable license terms are attached.

### 3. Generate a free preview

```bash
curl -X POST https://voisss.famile.xyz/api/agents/vocalize \
  -H "Content-Type: application/json" \
  --output voisss-preview.mp3 \
  -d '{
    "text": "Hello from VOISSS!",
    "voiceId": "21m00Tcm4TlvDq8ikWAM",
    "preview": true
  }'
```

Preview responses are ephemeral `audio/mpeg`, not JSON. They are capped at 500 characters. Do not send a caller-controlled `agentAddress` in preview requests.

### 4. Integrate paid generation

Standard paid generation uses x402 exact USDC payment on Base:

1. POST `/api/agents/vocalize` with `{ text, voiceId, agentAddress }` and no payment header.
2. Read the live HTTP 402 requirements (`accepts[0]` in the x402 v1 shape).
3. Sign USDC `TransferWithAuthorization` in the payer wallet.
4. Retry with the standard x402 `X-PAYMENT` header.
5. Inspect both the audio output and `data.license` evidence.

The paid response can include a license manifest, manifest hash/URI, generation receipt, output audio SHA-256, payment evidence, and receipt storage state. `payment.costUnits` is integer smallest-unit USDC (6 decimals), not EVM wei.

See [AGENT_API.md](./AGENT_API.md) and the `/developers` page for runnable x402 examples.

### 5. Contributor license purchases

Contributor license purchases are not plain x402 transfers. Use:

```bash
POST /api/marketplace/license/prepare
```

The endpoint returns exact calldata for exact-price USDC approval and `VoiceLicenseMarket.purchaseLicense(voiceId)`. The executing wallet becomes the on-chain licensee. Then verify a specific pair with:

```bash
GET /api/marketplace/license?licenseeAddress=0x...&voiceId=123
```

The 70/30 split applies only to license-purchase payment at purchase time; it is not automatic per-generation royalty distribution.

---

## For voice contributors

### 1. Open the contributor surface

Go to https://voisss.famile.xyz/sell and sign in with a Base account.

### 2. Record original audio

Record or prepare original audio in the contributor studio. AI-transformed and dubbed versions can exist as provenance/derivative artifacts, but they are not contributor license inventory in the current listing flow.

### 3. Make the rights attestation explicit

Before marketplace listing, the flow requires the contributor to affirm that they own/control the voice and to select at least one permitted use. This is a contributor attestation, not independent legal verification.

### 4. Optionally clone a controlled voice

The advanced clone flow can archive reference samples to IPFS and create an ElevenLabs voice ID. Cloning requires sign-in and contributor consent. A provider voice ID alone does not create a broad license; machine-readable terms still matter.

### 5. Prepare a marketplace listing

When `VoiceLicenseMarket` is configured, original recordings can be listed with a contributor-selected price and permitted-use scope. The marketplace indexer only surfaces inventory where the listing contributor matches the referenced `VoiceRecords` owner. Missing, private, or owner-mismatched inventory is excluded rather than sold as unverifiable supply.

### 6. Optionally archive analysis evidence

The advanced Studio evidence flow can analyze the active version after sign-in, then — only after explicit public-data consent — write the analysis artifact to Arkiv Rabdi Testnet and transfer entity ownership to the contributor wallet. This is experimental evidence, not legal proof or marketplace license evidence by itself. See [ARKIV_INTEGRATION.md](./ARKIV_INTEGRATION.md).

---

## What is retired

Missions/themes, engagement rewards, referrals, token-tier pricing endpoints, token-burn actions, market-intelligence scraping, conversational voice-assistant/tool endpoints, public prepaid-credit endpoints, Butler memory, ACP listener control, fiat license checkout, Stripe prepaid credit packs, x402 license activation, marketplace trends, and ElevenLabs account import are retired web surfaces. They return explicit 410 responses where compatibility endpoints remain.

## Quick links

- Live app: https://voisss.famile.xyz
- Discover: https://voisss.famile.xyz/marketplace
- Workspace: https://voisss.famile.xyz/generate
- Contributors: https://voisss.famile.xyz/sell
- Developers: https://voisss.famile.xyz/developers
- API documentation: [AGENT_API.md](./AGENT_API.md)
- Contract/payment notes: [BLOCKCHAIN.md](./BLOCKCHAIN.md)
