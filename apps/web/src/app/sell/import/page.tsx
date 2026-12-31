import Link from "next/link";
import { Notice } from "@/components/ui";

export default function ImportVoicePage() {
  return (
    <main id="listening-main">
      <div className="lr-wrap" style={{ paddingBottom: "var(--lr-space-2xl)" }}>
        <header className="lr-discover-head">
          <h1 className="lr-h1" style={{ fontSize: "clamp(2rem, 4vw, 3rem)" }}>
            ElevenLabs import is paused.
          </h1>
          <p className="lr-lede">
            VOISSS is not accepting imported provider voices until ownership,
            provider terms, contributor consent, and publication status can be
            represented verifiably end-to-end.
          </p>
        </header>
        <Notice>
          <p style={{ margin: 0, fontWeight: 600, color: "var(--lr-ink)" }}>
            Why this was retired
          </p>
          <p style={{ margin: "0.4rem 0 0.75rem" }}>
            The previous flow stored imports as pending publication but did not
            complete marketplace publication or prove that the importer had
            rights to sublicense the voice. That was not strong enough for a
            licensing marketplace.
          </p>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <Link href="/sell" className="lr-btn lr-btn-primary">
              Record your own voice
            </Link>
            <Link href="/marketplace" className="lr-btn lr-btn-ghost">
              Browse existing voices
            </Link>
          </div>
        </Notice>
      </div>
    </main>
  );
}
