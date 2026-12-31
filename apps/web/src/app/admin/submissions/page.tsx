import Link from "next/link";

export default function AdminSubmissionsPage() {
  return (
    <main id="listening-main">
      <div className="lr-wrap lr-dark" style={{ paddingBottom: "var(--lr-space-2xl)" }}>
        <section className="lr-card" style={{ marginTop: "var(--lr-space-xl)" }}>
          <p className="lr-kicker">Retired surface</p>
          <h1 className="lr-h1" style={{ fontSize: "clamp(1.8rem, 4vw, 2.75rem)" }}>
            Mission submissions are retired
          </h1>
          <p className="lr-quiet" style={{ maxWidth: "46rem" }}>
            VOISSS no longer operates mission submission review or manual engagement rewards.
            The old reward endpoint did not transfer tokens and must not be treated as a payable
            balance ledger. The focused contributor surface is now rights-evidenced voice licensing.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/sell" className="lr-btn lr-btn-primary">
              Contributor licensing
            </Link>
            <Link href="/marketplace" className="lr-btn lr-btn-ghost">
              Browse marketplace
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
