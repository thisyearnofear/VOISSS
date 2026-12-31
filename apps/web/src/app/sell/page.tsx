"use client";

import { useMemo, useState, Suspense, useCallback, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import RecordingStudio from "../../components/RecordingStudio";
import StudioRecordingsList from "../../components/StudioRecordingsList";
import { useRecordings } from "../../hooks/queries/useRecordings";
import { useAuth } from "../../contexts/AuthContext";
import { ArrowRight, Zap } from "lucide-react";
import { initWebMCP } from "../../lib/webmcp";
import { Chip, Disclosure, Notice } from "@/components/ui";

type StudioStep = "choose" | "record" | "manage";

function StudioPageInner() {
  const searchParams = useSearchParams();
  const templateId = useMemo(
    () => searchParams.get("templateId") || undefined,
    [searchParams],
  );
  const [localRecordings, setLocalRecordings] = useState<
    Array<{
      id: string;
      title: string;
      duration: number;
      blob: Blob;
      createdAt: string;
    }>
  >([]);
  const [activeStep, setActiveStep] = useState<StudioStep>("choose");

  const { isAuthenticated, address } = useAuth();
  const { data: allRecordings = [], isLoading: isLoadingRecordings } =
    useRecordings();

  // Register WebMCP tools for AI agents (runs once on mount)
  useEffect(() => {
    initWebMCP().catch(console.error);
  }, []);

  interface RecordingWithIpfs {
    id: string;
    title: string;
    duration: number;
    createdAt: string | Date;
    onChain?: boolean;
    ipfsHash?: string;
  }

  const handleRecordingComplete = (audioBlob: Blob, duration: number) => {
    const newRecording = {
      id: Date.now().toString(),
      title: `Recording ${localRecordings.length + 1}`,
      duration,
      blob: audioBlob,
      createdAt: new Date().toISOString(),
    };
    setLocalRecordings((prev) => [newRecording, ...prev]);
    setActiveStep("manage");
  };

  const handleDeleteLocal = useCallback((recordingId: string) => {
    setLocalRecordings((prev) => prev.filter((r) => r.id !== recordingId));
  }, []);

  return (
    <main id="listening-main">
      <div className="lr-wrap">
        <nav className="lr-breadcrumb" aria-label="Breadcrumb">
          <Link href="/marketplace">Discover voices</Link>
          <span aria-hidden>/</span>
          <span aria-current="page">License your voice</span>
        </nav>

        <header
          className="lr-discover-head"
          style={{ paddingTop: "var(--lr-space-md)" }}
        >
          <h1
            className="lr-h1"
            style={{ fontSize: "clamp(2.2rem, 4vw, 3.4rem)" }}
          >
            License your voice.
          </h1>
          <p className="lr-lede">
            Record or prepare a rights-evidenced contributor listing. License purchases split 70% to you when they happen.
          </p>
        </header>

        {/* Tier 0 — the contributor path. */}
        {activeStep === "choose" && (
          <div className="lr-options">
            <button
              className="lr-option"
              onClick={() => setActiveStep("record")}
            >
              <h3>
                <Zap className="w-5 h-5" aria-hidden /> Record and prepare a listing
              </h3>
              <p>
                Record original audio, review versions, prepare metadata, and
                publish a contributor listing you are authorized to license.
              </p>
              <span className="lr-option-cta">
                Open studio <ArrowRight className="w-3 h-3" aria-hidden />
              </span>
            </button>

            <Link className="lr-option" href="/sell/dashboard">
              <h3>
                <ArrowRight className="w-5 h-5" aria-hidden /> Manage existing listings
              </h3>
              <p>
                Review live contributor listings, pricing, sales counts, and
                provenance state.
              </p>
              <span className="lr-option-cta">
                Open dashboard <ArrowRight className="w-3 h-3" aria-hidden />
              </span>
            </Link>
          </div>
        )}

        {activeStep === "manage" && (
          <Notice style={{ marginTop: "var(--lr-space-lg)" }}>
            <p style={{ margin: 0, fontWeight: 600, color: "var(--lr-ink)" }}>
              Recording saved — what&apos;s next?
            </p>
            <p style={{ margin: "0.4rem 0 0.75rem" }}>
              {!isAuthenticated
                ? "Sign in via the top nav before saving provenance or creating a contributor listing."
                : "If marketplace listing was enabled during save, review it in the contributor dashboard. If not, provenance is saved but retroactive listing is not implemented yet."}
            </p>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <Link href="/sell/dashboard" className="lr-btn lr-btn-primary">
                Review contributor dashboard
              </Link>
              <Link href="/generate" className="lr-btn lr-btn-ghost">
                Preview agent experience
              </Link>
            </div>
          </Notice>
        )}

        {activeStep === "record" && (
          <div
            id="recording-section"
            style={{ marginTop: "var(--lr-space-lg)" }}
          >
            <Chip
              onClick={() => setActiveStep("choose")}
              style={{ marginBottom: "0.75rem" }}
            >
              &larr; Back to options
            </Chip>
            {/* Recording studios are pre-LR legacy surfaces — wrapped in a
                dark inset until they get their own migration pass. */}
            <div className="lr-legacy-inset">
              <RecordingStudio
                onRecordingComplete={handleRecordingComplete}
                initialTranscriptTemplateId={templateId}
              />
            </div>
          </div>
        )}

        {/* Tier 1 — how the contributor journey works. */}
        <Disclosure
          title="How selling works"
          variant="section"
          id="how-selling-works"
          style={{ marginTop: "var(--lr-space-xl)" }}
        >
          <ol className="lr-reasons">
            <li>Record your own voice, or audio you are authorized to license.</li>
            <li>
              Publish an on-chain contributor listing and set the license price.
            </li>
            <li>
              When a buyer purchases that license, VoiceLicenseMarket pays 70%
              to the contributor and 30% to the protocol in USDC on Base.
              Generation availability and broader usage rights depend on the
              voice identity and license terms attached to the listing.
            </li>
          </ol>
        </Disclosure>

        {isAuthenticated &&
          (allRecordings.length > 0 || isLoadingRecordings) && (
            <section style={{ marginTop: "var(--lr-space-xl)" }}>
              <div className="lr-audition-head">
                <h2>Your recordings</h2>
                {isLoadingRecordings && <span role="status">Loading…</span>}
              </div>
              <div className="lr-legacy-inset">
                <StudioRecordingsList
                  recordings={allRecordings.map((r: RecordingWithIpfs) => ({
                    id: r.id,
                    title: r.title,
                    duration: r.duration,
                    createdAt:
                      typeof r.createdAt === "string"
                        ? r.createdAt
                        : r.createdAt instanceof Date
                          ? r.createdAt.toISOString()
                          : new Date().toISOString(),
                    tags: r.onChain ? ["on-chain"] : ["local"],
                    onChain: r.onChain,
                    ipfsHash: r.ipfsHash,
                  }))}
                  isLoading={isLoadingRecordings}
                />
              </div>
            </section>
          )}

        {!isAuthenticated && localRecordings.length > 0 && (
          <section
            style={{
              marginTop: "var(--lr-space-xl)",
              paddingBottom: "var(--lr-space-2xl)",
            }}
          >
            <div className="lr-audition-head">
              <h2>Session recordings</h2>
              <span>Sign in to save permanently</span>
            </div>
            <div className="lr-legacy-inset">
              <StudioRecordingsList
                recordings={localRecordings.map((r) => ({
                  id: r.id,
                  title: r.title,
                  duration: r.duration,
                  createdAt: r.createdAt,
                  tags: ["session"],
                }))}
                localRecordings={localRecordings}
                onDeleteLocal={handleDeleteLocal}
              />
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

export default function StudioPage() {
  return (
    <Suspense
      fallback={
        <main id="listening-main">
          <div className="lr-wrap" style={{ paddingTop: "4rem" }}>
            Loading studio…
          </div>
        </main>
      }
    >
      <StudioPageInner />
    </Suspense>
  );
}
