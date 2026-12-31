# VOISSS × Arkiv Network Integration

> **Current status:** experimental evidence layer — Arkiv writes are explicit, authenticated contributor actions on Rabdi Testnet. They are not production-grade legal provenance, C2PA signing, or marketplace license evidence by themselves.

VOISSS uses **Arkiv Rabdi Testnet** as a decentralized data layer for voice insights, human-likeness assessment artifacts, and contributor-controlled evidence archives. This enables user-owned, queryable storage for AI-generated voice analysis.

**Boundary:** these assessments are automated signals only. They do not verify a speaker's identity, consent, ownership, humanity in a legal/biometric sense, or licensing rights. The Arkiv write is evidence that a particular analysis artifact was archived, not independent proof that the underlying claim is true.

**Network:** Rabdi Testnet (Chain ID: `7794095`)

**Explorer:** https://rabdi.explorer.arkiv.network

**SDK:** `@arkiv-network/sdk` `^1.0.1`

**Migration note:** Braga Testnet sunset on August 12, 2026. Braga entities do not carry over to Rabdi. This integration is a fresh Rabdi evidence namespace, not a migration of pre-existing Braga entities.

---

## Entity Schemas

Rabdi SDK 1.x is schema-based. Entities are written through named schemas, which also tag entities with an indexed `arkiv.schema` attribute. The complete analysis artifact is stored as JSON in a non-indexed `payload` bytes column; filterable metadata is stored in typed attributes.

### `voisss.voiceInsight.v1`

Stores AI-generated voice analysis including emotional analysis, sentiment scores, and transcription metadata.

| Attribute | Type | Indexed | Purpose |
|-----------|------|---------|---------|
| `project` | `str` | yes | `VOISSS_RABDI_EVIDENCE_V1` |
| `entityType` | `str` | yes | `VoiceInsight` |
| `ownerAddress` | `addr` | yes | Contributor wallet mirrored for compatibility |
| `title` | `str` | no | Insight title, truncated to Arkiv's 128-byte string limit |
| `createdAt` | `u64` | yes | Milliseconds since Unix epoch; enables `gt()` / `lt()` range queries |
| `payload` | `bytes` | no | JSON analysis artifact, max 128 KiB |

### `voisss.humanityCertificate.v1`

Stores automated assessment artifacts linked to voice insights. Despite the legacy entity type name `HumanityCertificate`, this is not proof of humanity, identity, consent, ownership, or licensing rights.

| Attribute | Type | Indexed | Purpose |
|-----------|------|---------|---------|
| `project` | `str` | yes | `VOISSS_RABDI_EVIDENCE_V1` |
| `entityType` | `str` | yes | `HumanityCertificate` |
| `ownerAddress` | `addr` | yes | Contributor wallet mirrored for compatibility |
| `title` | `str` | no | Currently empty for certificates |
| `createdAt` | `u64` | yes | Milliseconds since Unix epoch |
| `parentInsightId` | `key` | yes | Entity key of the parent VoiceInsight |
| `status` | `str` | yes | `certain` / `uncertain` or model-specific status |
| `badge` | `str` | no | Model-generated assessment label |
| `payload` | `bytes` | no | JSON assessment artifact, max 128 KiB |

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/arkiv/save-insight` | Create a VoiceInsight entity |
| POST | `/api/arkiv/save-certificate` | Create a human-likeness assessment entity (legacy schema name: HumanityCertificate) |
| POST | `/api/arkiv/save-batch` | Create insight + assessment, link them, and transfer ownership |
| GET | `/api/arkiv/query` | Query entities with combinable filters |
| GET | `/api/health` | Service status and configured features |

---

## Key Features

### 1. User Ownership
The server wallet creates entities, then transfers `$owner` to the user's wallet. Reads filter on the system `$owner` attribute, not just the mirrored `ownerAddress` column, so wallet-gated reads follow actual Arkiv ownership.

### 2. Batch Operations
`POST /api/arkiv/save-batch` creates the insight and certificate in one transaction, then patches the certificate with the parent key and transfers both ownership records in a second transaction. The parent key is not optimistically predicted because concurrent serverless writes can make key prediction unsafe.

### 3. Numeric Time Attributes
`createdAt` is stored as `u64` milliseconds, enabling `gt()` / `lt()` time-range queries.

### 4. Expiration and Renewal
Rabdi caps initial entity lifetimes at about 182 days. VOISSS therefore uses:

- Working drafts: 30 days
- Archive insights: maximum initial lifetime, renewable
- Assessment artifacts: maximum initial lifetime, renewable

Entities are created with `permissionlessExtension: true`, so their expiry can be extended without transferring control back to VOISSS. The previous Braga-era 365/730-day initial expirations are not available on Rabdi.

### 5. Idempotent Writes
Include the `Idempotency-Key` header for best-effort duplicate prevention. The current cache is process memory, so it is not globally atomic across serverless isolates. The Studio flow generates one key per completed analysis and reuses it across archive retries.

### 6. Advanced Querying
Combinable query filters: `ownerAddress`, `entityType`, `createdAfter`, `createdBefore`, and `searchTerm`, plus `limit` and `offset` pagination. `limit` is capped at 100 results per page. `searchTerm` currently matches title metadata only; it is not full-text search over transcripts or other payload fields. Owner-filtered queries bypass the short-lived query cache so newly archived contributor evidence is visible immediately.

### 7. Explorer Verification
Every entity links to the Rabdi explorer at:
`https://rabdi.explorer.arkiv.network/entity/{entityKey}`

### 8. Contributor Studio UX
The contributor-facing Studio flow is explicitly opt-in:

1. **Analyze active version** runs transcription, metadata generation, and automated assessment first. Nothing is archived automatically.
2. Analysis and archiving both require wallet sign-in. If the contributor is signed out, the analysis action prompts sign-in first; nothing is archived automatically.
3. After reviewing the analysis, the contributor must check a consent box confirming that the complete artifact will be public on Arkiv Rabdi Testnet.
4. When an assessment exists, the UI uses `/api/arkiv/save-batch` so the insight and assessment are created and linked as one evidence flow. Without an assessment, it falls back to `/api/arkiv/save-insight`.
5. The success state links the analysis entity, assessment entity when present, and ownership-transfer transaction, and states that the artifact is owned by the contributor wallet.
6. The evidence archive is owner-scoped, debounces title search, and pages through results 20 at a time using the public `offset` query parameter.

The archive UI still treats these artifacts as experimental evidence signals, not legal proof or identity verification, and renewal UX is pending.

---

## Quick Demo

Writes require an authenticated VOISSS session. Export a session token as `VOISSS_SESSION_TOKEN`, or use the browser UI where the session cookie is already present.

### 1. Create an insight entity
```bash
curl -X POST https://voisss.famile.xyz/api/arkiv/save-insight \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $VOISSS_SESSION_TOKEN" \
  -H "Idempotency-Key: demo123" \
  -d '{
    "ownerAddress": "0xYourWallet",
    "insight": {
      "transcript": "This is a test voice insight",
      "title": "Voice Analysis Test",
      "summary": ["Test summary"],
      "tags": ["test"],
      "actionItems": []
    }
  }'
```

### 2. Query entities
```bash
curl "https://voisss.famile.xyz/api/arkiv/query?entityType=VoiceInsight&ownerAddress=0xYourWallet&limit=5&offset=0"

# Next page:
curl "https://voisss.famile.xyz/api/arkiv/query?entityType=VoiceInsight&ownerAddress=0xYourWallet&limit=5&offset=5"
```

### 3. Verify on Arkiv Explorer
Every write response includes entity and transaction explorer URLs.

### 4. Batch create with ownership transfer
```bash
curl -X POST https://voisss.famile.xyz/api/arkiv/save-batch \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $VOISSS_SESSION_TOKEN" \
  -H "Idempotency-Key: batch-demo-1" \
  -d '{
    "ownerAddress": "0xYourWallet",
    "insight": {
      "transcript": "Analysis of podcast recording",
      "title": "Podcast Analysis",
      "summary": ["Test summary"],
      "tags": ["test"],
      "actionItems": []
    },
    "cert": {
      "status": "uncertain",
      "badge": "demo assessment",
      "confidence": 0.5,
      "verdict": "Demo artifact only",
      "humanSignals": [],
      "aiArtifacts": [],
      "provenanceNotes": []
    }
  }'
```

---

## Health Check

```bash
curl https://voisss.famile.xyz/api/health
```

Returns Arkiv configuration, explorer/network status, and available features.

---

## Environment Variables

```bash
ARKIV_PRIVATE_KEY=            # Server-only private key for Rabdi entity writes
ARKIV_ACCESS_KEY=             # Optional Arkiv RPC access key; empty uses the rate-limited public endpoint
```

The wallet used for writes needs Rabdi testnet funds. `ARKIV_ACCESS_KEY` is not a user secret, but it should still be configured as a server-side runtime value rather than a `NEXT_PUBLIC_*` variable.

### Funding the Rabdi writer

Rabdi write gas is paid in **testnet tGLM**, not ETH or USDC. tGLM is a valueless test token available from the Arkiv faucet at `https://hub.arkiv.network/faucet`.

The writer address is derived from the server-only `ARKIV_PRIVATE_KEY`; always re-derive or verify it before funding because rotating the key changes the address. The local writer configured during the Rabdi migration was:

```text
0x0b283B38B901dE19e0Ab94AdA965e552EA0F6AC1
```

Gas cost scales mainly with evidence payload size. At the observed Rabdi gas price of 1 gwei, simulation against block 2676667 produced these approximate costs:

| Operation shape | Approximate cost |
|-----------------|------------------|
| 1 KiB insight create | 0.00062 tGLM |
| 1 KiB insight create + ownership transfer | 0.00066 tGLM |
| 8 KiB insight create | 0.00161 tGLM |
| Two 8 KiB creates in one batch | 0.00319 tGLM |
| 32 KiB insight create | 0.00533 tGLM |
| Two 32 KiB creates in one batch | 0.01063 tGLM |
| Ownership transfer alone | 0.000043 tGLM |
| Certificate patch + ownership transfer | ~0.00068 tGLM |

For initial smoke testing, **0.01 tGLM is enough for several small writes**, but keeping **0.05–0.1 tGLM** on the writer gives comfortable headroom for larger transcripts and repeated batch tests. If the faucet dispenses a fixed smaller amount, claim what it offers and check the balance before writing.

---

## Migration semantics and rollout checklist

The HTTP route shapes are intentionally preserved, but the chain-backed semantics changed with Rabdi:

- Braga entities are not readable through this integration; Rabdi is a fresh evidence namespace.
- Writes now use schema-tagged typed attributes instead of the legacy untyped payload/attribute API.
- Initial archive/certificate lifetimes are capped at about 182 days and must be renewed for longer retention.
- Reads filter on actual system ownership (`$owner`) and sort newest-first by the indexed `createdAt` attribute.
- The migration preserves the previous mutability model. Rabdi also supports immutable `readonly` creation flags; enabling them is a separate product decision because it changes whether owners can revise evidence attributes after archiving.

Production rollout status as of 2026-12-31:

- `ARKIV_ACCESS_KEY` and the funded writer `ARKIV_PRIVATE_KEY` are configured on the production `voisss-web` Worker.
- The Rabdi migration is deployed; `/api/health` reports `network: "rabdi-testnet"`, `chainId: 7794095`, and `accessKeyConfigured: true`.
- The contributor-facing evidence UX is deployed through commit `0f828e1` (`voisss-web` version `bd95214c-d7a1-4d14-b9c4-6b314c1533c0`), including the sign-in-first analysis flow, consent-gated archiving copy, and the worker-compatible analysis-service import fix.
- The production read path was verified through `/api/arkiv/query`, including distinct `offset=0` and `offset=1` pages; unauthenticated analysis and evidence writes correctly return 401.
- Service-level Rabdi writes, ownership transfer, batch certificate linkage, and typed reads were smoke-tested before deployment with short-lived test entities.

Before relying on contributor-facing evidence:

1. Write one authenticated smoke-test insight through the Studio UI.
2. Verify the entity and ownership transaction in the Rabdi explorer, then confirm it appears in the in-app evidence archive.
3. Add renewal UX or automation before treating the archive as long-lived evidence; initial Rabdi lifetimes are capped at about 182 days.
4. Decide whether future evidence entities should use `readonly` creation flags for stronger tamper evidence.

## Related Docs

- [Blockchain & Marketplace](./BLOCKCHAIN.md) — Smart contracts, tokens, and payments
- [Agent API Reference](./AGENT_API.md) — Voice generation and agent integration
