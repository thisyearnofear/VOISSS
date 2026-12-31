import Link from "next/link";
import { Button, Notice } from "@/components/ui";

export default function BenchmarksPage() {
  return (
    <main id="listening-main">
      <div className="lr-wrap" style={{ paddingTop: "4rem", maxWidth: "760px" }}>
        <h1 className="lr-h1" style={{ fontSize: "clamp(2.2rem, 4vw, 3.4rem)" }}>
          Benchmarks retired.
        </h1>
        <p className="lr-lede">
          The public Jev-versus-GPT comparison was a hackathon evaluation surface,
          not part of the focused rights-evidenced voice marketplace.
        </p>
        <Notice style={{ marginTop: "1.5rem" }}>
          Production matching now has one path: <code>/api/marketplace/voice-match</code>.
          Removing the duplicate evaluator avoids doubling AI provider spend on every
          marketplace brief and keeps the product surface coherent.
        </Notice>
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginTop: "1.5rem" }}>
          <Link href="/marketplace" className="lr-btn lr-btn-primary">Discover voices</Link>
          <Link href="/developers"><Button variant="ghost">Developer API</Button></Link>
        </div>
      </div>
    </main>
  );
}
