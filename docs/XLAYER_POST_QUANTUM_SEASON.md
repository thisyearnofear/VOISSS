# VOISSS × X Layer Post-Quantum Season — backup assessment

Assessment written 2026-12-30. This is not an active build plan. It records
how VOISSS could fit the X Layer × Pump.fun "Post-Quantum Season" hackathon if
the stronger Cognivern entry is not used.

## Decision

**VOISSS is a credible backup candidate, not the primary recommendation.**

The best VOISSS-shaped entry is:

> **Post-quantum voice-consent and licensing receipts for AI agents** — a
> contributor consent/license manifest is signed with an ML-DSA key, verified
> onchain through X Layer's post-quantum precompile, and checked by an agent
> before it pays for or uses a voice.

This is a real product problem: voice consent and licensing artifacts need to
remain verifiable for much longer than a normal session or payment receipt.
It is therefore a better post-quantum fit than simply wrapping an existing
NFT or payment flow in PQ branding.

Cognivern remains the stronger primary candidate because it already has an
active X Layer mainnet proof contract and backend anchoring path. VOISSS would
need both a new X Layer integration and completion of the licensing evidence
surface inside the hackathon window.

## Rule and capability caveats

The official signup page, OKX post-quantum article, and X Layer SDK page were
held by the local content guard during assessment. Do not treat this document
as confirmation of eligibility, judging weights, submission materials, or the
exact prize split. Verify the official rules manually before registering.

The readable official X Layer v0.8.2 release notes confirm these mainnet
verification precompiles:

- ML-DSA-65: `0x786c617965720000000000000000000000000100`
- SLH-DSA-SHA2-128s: `0x786c617965720000000000000000000000000101`

Source: <https://github.com/okx/xlayer-reth/releases/tag/v0.8.2>

Ordinary user wallets should not be assumed to support post-quantum signing
yet. The practical design is issuer/backend-signed evidence verified inside a
contract, not a user-wallet PQ signature flow.

## Why VOISSS is plausible

VOISSS already has the missing product container that many cryptography demos
lack:

- live agent-facing voice APIs and x402 payment flows;
- contributor-oriented licensing and revenue-split economics;
- provenance and rights as first-order product concepts;
- real demand for long-lived evidence that a voice was licensed, consented,
  or cleared for a specific use.

The existing blockchain documentation already centers Base-mainnet agent
registry, voice records, x402 payment authorization, and the planned
`VoiceLicenseMarket` licensing contract. See
[`BLOCKCHAIN.md`](./BLOCKCHAIN.md).

A competitive hackathon entry would not need to invent a reason for the
signature to exist. It would make the license/consent artifact more durable
and migration-ready.

## Why it is not the primary entry

1. **No existing X Layer surface.** The production contracts and payment
   system are centered on Base; mobile work is separate. The X Layer contract,
   deployment, explorer evidence, and operational wallet path would all be new.
2. **The licensing surface is incomplete.** `VoiceLicenseMarket` is documented
   as deploying to Base Mainnet, not as an already-completed production rail.
   A hackathon entry would have to finish product scope before the PQ-specific
   differentiator is visible.
3. **The week is short.** Registration closes Jan 6 2027 23:59 UTC. A narrow
   Cognivern proof-verifier upgrade is much easier to make credible in that
   window than a cross-chain licensing launch.
4. **Consumer-wallet PQ is unavailable.** VOISSS should not pitch a flow where
   contributors or agents sign with PQ wallets unless the official wallet path
   is verified. Issuer-signed evidence avoids that dependency but is less
   visually magical.

## If activated: narrow build shape

Working title: **Quantum-safe voice license receipts**.

1. Define a canonical consent/license manifest:
   contributor identity or pseudonymous id, voice id, license type, permitted
   use, expiry, price/terms hash, evidence URI, and chain/contract metadata.
2. Have the VOISSS issuer/backend sign the canonical manifest with ML-DSA-65
   using the official X Layer SDK.
3. Deploy a small X Layer verifier/registry contract that calls the ML-DSA
   precompile and stores only verified manifest commitments.
4. Add a read path that an agent can call before generation or payment:
   valid license receipt, expired/revoked receipt, or no receipt.
5. Demonstrate two paths:
   - valid signed consent/license manifest accepted and anchored;
   - one-byte tamper or wrong key rejected before the agent proceeds.
6. Optionally connect the check to the existing x402 payment decision, but do
   not require a large payment or a broad marketplace migration for the demo.
7. Only after the verifier works, consider a non-transferable license-status
   badge. The badge is a representation of verification, not the proof itself.

## Pre-existing vs new-work boundary

**Pre-existing:**

- VOISSS marketplace, contributor economics, voice APIs, x402 payment flows,
  and Base contracts;
- licensing concepts, pricing model, revenue split, and rights/provenance
  positioning;
- agent discovery surfaces and production deployment.

**New hackathon work required:**

- canonical license/consent manifest schema;
- ML-DSA key generation/custody and signing path;
- X Layer verifier/registry contract and mainnet deployment;
- agent-side verification/read path;
- tamper-rejection demo and explorer evidence;
- documentation that separates PQ verification from broader legal claims.

## Honesty boundaries

- A verified PQ signature proves that a specific key signed a specific
  manifest. It does not prove legal consent was validly obtained, that a voice
  contributor is a particular real-world person, or that downstream use always
  complies with the license.
- Revocation, expiry, jurisdiction, identity verification, and dispute handling
  still need explicit product design.
- A badge or SBT is not inherently post-quantum.
- Do not claim the entire payment or wallet flow is quantum-safe if ordinary
  transactions still use ECDSA. The accurate claim is narrower: the consent or
  license evidence is post-quantum-verifiable on X Layer.

## Activation checklist

Activate this backup only if Cognivern is not entered and the operator accepts
the larger scope. Then:

1. Manually verify official rules, especially existing-project eligibility and
   whether mainnet deployment is mandatory.
2. Confirm the official X Layer SDK API and pin a vetted version.
3. Choose one license workflow — non-exclusive agent use is enough.
4. Build the manifest and verifier before touching UI polish.
5. Keep the demo to one accepted receipt and one rejected tampered receipt.
6. Do not migrate the whole marketplace, payment graph, or contributor base to
   X Layer during the hackathon.

## Status

- 2026-12-30 — backup assessment recorded; not activated; not entered.
