# VOISSS × 2026 Bittensor Global Hackathon — backup assessment

> **Current status:** archived/reference-only — Historical hackathon material. It is not part of the focused voice license-evidence product.


Assessment written 2026-12-24. This is not an active build plan yet. It records
how VOISSS could fit the hackathon if the primary AeroLoop Track 1 entry is
blocked.

## Decision

**VOISSS is a backup Track 3 candidate — Build with Bittensor Subnets.**

It should not be built in parallel with AeroLoop because the hackathon rules
allow each participant only one team and one submitted project. The selected
primary entry is AeroLoop in Track 1.

Activate this document only if one of these happens before the final deadline:

- AeroLoop cannot obtain testnet TAO or a Testnet NetUID in time;
- the AeroLoop subnet mechanism cannot produce a credible validator scoring
  loop;
- the team explicitly decides the smaller Track 3 prize is a better use of the
  remaining window.

## Why VOISSS is plausible

VOISSS already has what many Track 3 projects lack: a live product, agent-native
APIs, payments, provenance, contributor economics, and a real end-user workflow.
A Bittensor entry would not need to invent the product container.

A credible Track 3 concept is:

> **Decentralized voice production with licensed provenance.** An agent
> describes the voice it needs; VOISSS routes the request through multiple
> Bittensor voice subnets for generation, transcription/quality control, and
> synthetic-voice detection, then binds the selected output to VOISSS licensing
> and contributor provenance.

Possible subnet roles, subject to current ecosystem verification before any
implementation:

- voice generation / prompt-following TTS;
- speech-to-text or transcription quality checking;
- deepfake/synthetic-voice detection;
- translation or multilingual voice transformation;
- optionally a separate text/image subnet for briefing or creative direction.

Track 3 gives bonus points for meaningful multi-subnet integrations, up to 10
additional points for five or more distinct subnets. The integrations must be
functional and central, not decorative.

## Why it is not the primary entry

The risk is strategic, not technical: Bittensor may look bolted on.

VOISSS's moat is licensing, provenance, agent commerce, and contributor payout.
Today its generation pipeline relies on centralized providers such as
ElevenLabs. If a hackathon entry merely swaps one inference provider for a
subnet, judges may see a commodity integration rather than a product that is
better because Bittensor exists.

A competitive entry therefore has to prove at least one concrete advantage:

- lower cost per usable voice minute;
- better prompt adherence or voice-trait control;
- independent synthetic-voice/deepfake verification;
- multi-provider resilience when one subnet or model is unavailable;
- rights-cleared contributor voices that subnets cannot supply on their own.

Without one measured advantage, VOISSS is a weaker hackathon candidate than
AeroLoop.

## Pre-existing vs new-work boundary if activated

**Pre-existing:**

- live VOISSS marketplace, APIs, payment rails, contributor economics, and
  provenance contracts;
- ElevenLabs/Gemini generation and analysis pipeline;
- intent-based voice matching;
- mobile/web/Flutter product surfaces;
- voice licensing and rights infrastructure.

**New hackathon work required:**

- real integration with at least two distinct Bittensor subnets;
- measurable routing/quality/cost comparison against the current centralized
  pipeline;
- a user-facing provenance view showing which subnet produced or verified each
  artifact;
- failure/fallback behavior when subnet responses are unavailable or low
  quality;
- demo video and short pitch centered on the subnet-enabled workflow.

## Activation checklist

If this becomes the active entry, first verify the current state of voice and
audio subnets from primary sources. Then implement in this order:

1. Pick one narrow user workflow, preferably agentic voiceover generation for
   a short silent-film clip or a product announcement.
2. Integrate one generation subnet end to end.
3. Add a second, independent verification/transcription subnet.
4. Measure cost, latency, failure rate, and quality against the existing
   ElevenLabs baseline.
5. Only then add more subnet integrations where they improve the workflow.
6. Keep all licensing/provenance claims exact; do not imply a subnet confers
   rights it does not confer.

## Final deadline

Final submission deadline: **2027-01-19 23:59 UTC+8 (15:59 UTC)**. Track 3 does not require
creating a new subnet or Testnet NetUID, but it does require a working prototype,
open-source repo, demo video, and short go-to-market pitch.
