# Voice the Silence — submission text

> **Current status:** archived/reference-only — Historical submission material. Verify current behavior in AGENT_API.md before reusing claims.


**Tagline:** A silent-film dubbing contest that secretly builds the world's most
honest voice marketplace.

## What it does

Chaplin's been silent for 107 years. Voice the Silence lets the internet fix that.

Each week a public-domain silent clip goes up. You watch it muted, draft lines
(alone or with a vision-aware AI co-writer), then voice it yourself — recording
over the footage with live captions — or hand your script to an AI voice. Every
take lists **blind** behind a persona, the crowd votes with reactions, and a
live leaderboard streams updates in real time.

The twist: one of the takes is machine-generated — and the moment you vote on
it, the app reveals what you just did. Every take is consented, audition-grade
voice inventory: winners carry a "licensed on VOISSS" footer into the real
marketplace at voisss.famile.xyz. The game is the supply side.

## Why it matters (the opportunity + who it's for)

The AI voice market is projected to grow from $4.2B (2025) to **$20.7B by 2031**
(30.7% CAGR — MarketsandMarkets). At the same time, the supply side is broken:

- **21% of professional voice actors** report knowingly losing work to AI —
  up from ~15% a year earlier (NAVA 2026 State of Voiceover)
- **1 in 5 voice actors** is certain an unpaid audition was reused as the
  finished job or recorded for AI training without consent (VoiceCrafters 2026
  survey, n=747)
- European voice actors report dubbing/ADR work "practically disappeared"
  (FIA 2026 sector report)

**ICP:** on the supply side, anyone with a voice and a sense of humor — the
contest turns a 60-second doodle into a consented, crowd-ranked audition, no
agent required. On the demand side, builders of AI agents, games, and content
studios who need authentic human voices with clean provenance instead of a
license-grey scrape. The blind-vote mechanic is what makes the inventory
trustworthy: rank comes from judged performance, not a demo reel, and the
machine-plant reveal proves the marketplace can tell human from machine.

## How it was built

- **Flutter** single codebase — runs as a web app and mobile app; the contest
  IS the front door (cinematic hero, clip shelf, theater mode).
- **Serverpod backend** (deployed live at butler.voisss.famile.xyz — Postgres
  16 + nginx + TLS on a real box, not localhost):
  - Type-safe generated client (`voisss_butler_client`) — zero REST glue
  - Binary audio uploads as `ByteData` params straight into Postgres `bytea`
  - **Streaming methods** — `watchLeaderboard` (live vote ticks) and the
    co-writer's token-by-token replies over websocket
  - Real generated migrations (`silence_clip`, `silence_entry`,
    `silence_vote`), applied on the deployed database
- **Storage provenance** — takes upload to Grove/Lens `lens://` immutable
  storage at write time; entries expose CDN gateway URLs
- **AI** — clip scene-guides distilled once per clip by a vision model feed a
  streaming LLM co-writer; AI-voice takes synthesize server-side (Kokoro) and
  are flagged `isAiGenerated` for the blind-vote reveal

## Links

- Backend API: https://butler.voisss.famile.xyz/
- Repo: https://github.com/thisyearnofear/VOISSS
- Demo video: output/voisss_vts_demo_v3.mp4 (1:46, 1920×1080)
