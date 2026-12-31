"use client";

import React, { useState, useCallback, useEffect, Suspense } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useWebAudioRecording } from "@/hooks/useWebAudioRecording";
import { useFreemiumStore, useSyncUserTier } from "@/store/freemiumStore";
import type { VoiceLicenseUseClass } from "@voisss/shared";
import { useVersionLedger } from "@voisss/shared/hooks/useVersionLedger";

// Core components (eager loaded)
import RecordingControls from "@/components/RecordingStudio/RecordingControls";
import DurationDisplay from "@/components/RecordingStudio/DurationDisplay";
import WaveformVisualization from "@/components/RecordingStudio/WaveformVisualization";
import ToastNotification from "@/components/RecordingStudio/ToastNotification";
import VersionSelection from "@/components/RecordingStudio/VersionSelection";
import AudioPreview from "@/components/RecordingStudio/AudioPreview";
import ActionButtons from "@/components/RecordingStudio/ActionButtons";
import RecordingTitle from "@/components/RecordingStudio/RecordingTitle";
import StudioInsightsPanel from "@/components/RecordingStudio/StudioInsightsPanel";
import { saveVersionLedger, getVersionLedger } from "@/lib/studio-db";
import { downloadBlob, formatFileSize, createObjectUrl } from "@/lib/browser-utils";
import { useRecordingSave } from "@/hooks/useRecordingSave";
import { buildContributorLicenseTerms } from "@/lib/contributor-license";
import { VOICE_LICENSE_MARKET_ADDRESS } from "@/contracts/VoiceLicenseMarketABI";

// Lazy load heavy components
const AIVoicePanel = React.lazy(() => import("@/components/RecordingStudio/AIVoicePanel"));
const ContributorClonePanel = React.lazy(() => import("@/components/RecordingStudio/ContributorClonePanel"));
const DubbingPanel = React.lazy(() => import("@/components/dubbing/DubbingPanel"));
const TranscriptComposer = React.lazy(() => import("@/components/RecordingStudio/TranscriptComposer"));
const ArkivMemoryExplorer = React.lazy(() => import("@/components/RecordingStudio/ArkivMemoryExplorer"));

// Loading fallback for lazy components
const PanelLoadingFallback = () => (
  <div className="flex items-center justify-center py-12">
    <div className="animate-pulse flex flex-col items-center gap-3">
      <div className="w-8 h-8 bg-indigo-500/20 rounded-full animate-spin border-2 border-indigo-500 border-t-transparent" />
      <span className="text-sm text-gray-400">Loading tools...</span>
    </div>
  </div>
);

interface RecordingStudioProps {
  onRecordingComplete?: (audioBlob: Blob, duration: number) => void;
  initialTranscriptTemplateId?: string;
}

interface SaveResult {
  type: string;
  success: boolean;
  error: string | null;
  ipfsHash: string;
  marketplaceError?: string;
}

export default function RecordingStudio({
  onRecordingComplete,
  initialTranscriptTemplateId,
}: RecordingStudioProps) {
  // Core recording state
  const {
    isRecording,
    isLoading,
    duration,
    audioBlob,
    error,
    waveformData,
    maxDurationReached,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
    cancelRecording,
  } = useWebAudioRecording();

  // Basic UI state
  const [isPaused, setIsPaused] = useState(false);
  const [recordingTitle, setRecordingTitle] = useState("");
  const [recordingDescription, setRecordingDescription] = useState("");
  const [recordingTags, setRecordingTags] = useState<string[]>([]);
  const [listOnMarketplace, setListOnMarketplace] = useState(false);
  const [marketplacePrice, setMarketplacePrice] = useState("49");
  const [marketplaceExclusive, setMarketplaceExclusive] = useState(false);
  const [licenseConsent, setLicenseConsent] = useState(false);
  const [licensePermittedUses, setLicensePermittedUses] = useState<VoiceLicenseUseClass[]>([]);
  const [recordingAnalysis, setRecordingAnalysis] = useState<{
    provider?: string;
    model?: string;
    humanityCertificate?: {
      status: "human-like" | "review-needed" | "uncertain";
      badge: string;
      confidence: number;
      verdict: string;
      humanSignals: string[];
      aiArtifacts: string[];
      provenanceNotes: string[];
    };
  } | null>(null);
  const [showSaveOptions, setShowSaveOptions] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<
    "voice" | "clone" | "dub" | "script" | "insights" | "memory" | null
  >(null);

  // Persistence State
  const [initialLedgerState, setInitialLedgerState] = useState<any>(null);

  // Restore session
  useEffect(() => {
    getVersionLedger().then((state) => {
      if (state) {
        setInitialLedgerState(state);
        // If restoring a session with versions, assume user wants to edit
        if (state.versions.length > 0) {
          setActiveTool("script");
        }
      }
    });
  }, []);

  // Unified version ledger (replaces: audioBlob, variantBlobFree, dubbedBlob, activeForgeBlob)
  const {
    versions,
    activeVersion,
    activeVersionId,
    addVersion,
    getVersion,
    setActiveVersion,
    deleteVersion,
  } = useVersionLedger(
    audioBlob,
    duration / 1000,
    initialLedgerState,
    saveVersionLedger
  );

  // AI Voice state (for panel UI only)
  const [voicesFree, setVoicesFree] = useState<
    { voiceId: string; name?: string }[]
  >([]);
  const [selectedVoiceFree, setSelectedVoiceFree] = useState("");
  const [isLoadingVoicesFree, setLoadingVoicesFree] = useState(false);
  const [isGeneratingFree, setGeneratingFree] = useState(false);

  // Toast state
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<"success" | "error">("error");


  // Version selection state (now maps to ledger versions)
  const [selectedVersionIds, setSelectedVersionIds] = useState<Set<string>>(
    new Set(["v0"])
  );

  const [isAdvancedMode, setIsAdvancedMode] = useState(false);

  // Auth and wallet state
  const { isAuthenticated, isAuthenticating, address, signIn } = useAuth();
  // Studio Mastery Settings (Ghost / Pro / VIP)

  // Agent verification

  // Studio workflow phases
  // Studio Hub State
  // activeTool moved up for persistence access

  // Memoize active version URL to prevent re-renders
  const [activePreviewUrl, setActivePreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!activeVersion?.blob) {
      setActivePreviewUrl(null);
      return;
    }
    const [url, cleanup] = createObjectUrl(activeVersion.blob);
    setActivePreviewUrl(url);
    return cleanup;
  }, [activeVersion?.blob]);

  // Freemium state
  const {
    canUseAIVoice,
    incrementAIVoiceUsage,
    getRemainingQuota,
  } = useFreemiumStore();

  // Sync tier via bridge — single source of truth (replaces manual setUserTier effect)
  useSyncUserTier(isAuthenticated && !!address);

  useEffect(() => {
    if (!audioBlob) {
      setPreviewUrl(null);
      return;
    }
    const [url, cleanup] = createObjectUrl(audioBlob);
    setPreviewUrl(url);
    return cleanup;
  }, [audioBlob]);

  // Show toast when max recording duration is reached
  useEffect(() => {
    if (maxDurationReached) {
      setToastType("success");
      setToastMessage(
        "Maximum 60 second recording limit reached. Recording saved automatically!"
      );
    }
  }, [maxDurationReached]);

  const remainingQuota = getRemainingQuota();

  // Recording handlers
  const handleStartRecording = useCallback(async () => {
    try {
      await startRecording();
      setIsPaused(false);
      setShowSaveOptions(false);
    } catch (error) {
      console.error("Failed to start recording:", error);
    }
  }, [startRecording]);

  const handleStopRecording = useCallback(async () => {
    try {
      const blob = await stopRecording();
      if (blob) {
        setShowSaveOptions(true);
        resetRecordingStates();
      }
    } catch (error) {
      console.error("Failed to stop recording:", error);
    }
  }, [stopRecording]);

  const handlePauseResume = useCallback(() => {
    if (isPaused) {
      resumeRecording();
      setIsPaused(false);
    } else {
      pauseRecording();
      setIsPaused(true);
    }
  }, [isPaused, pauseRecording, resumeRecording]);

  const handleCancelRecording = useCallback(() => {
    cancelRecording();
    setShowSaveOptions(false);
    setActiveTool(null);
    setRecordingTitle("");
    setRecordingDescription("");
    setRecordingTags([]);
    setListOnMarketplace(false);
    setMarketplacePrice("49");
    setMarketplaceExclusive(false);
    setLicenseConsent(false);
    setLicensePermittedUses([]);
    setRecordingAnalysis(null);
    setIsPaused(false);
    resetRecordingStates();
  }, [cancelRecording]);

  const resetRecordingStates = () => {
    setVoicesFree([]);
    setSelectedVoiceFree("");
    setLoadingVoicesFree(false);
    setGeneratingFree(false);
  };

  const handleApplyInsights = useCallback(
    (data: {
      title: string;
      summary: string;
      tags: string[];
      humanityCertificate?: {
        status: "human-like" | "review-needed" | "uncertain";
        badge: string;
        confidence: number;
        verdict: string;
        humanSignals: string[];
        aiArtifacts: string[];
        provenanceNotes: string[];
      };
      provider?: string;
      model?: string;
    }) => {
      setRecordingTitle(data.title);
      setRecordingDescription(data.summary);
      setRecordingTags(data.tags);
      setRecordingAnalysis({
        provider: data.provider,
        model: data.model,
        humanityCertificate: data.humanityCertificate,
      });
      setToastType("success");
      setToastMessage("AI Insights applied!");
    },
    []
  );

  const handleDownload = useCallback(() => {
    if (audioBlob) {
      const filename =
        recordingTitle || `recording-${new Date().toISOString()}.webm`;
      downloadBlob(audioBlob, filename);
    }
  }, [audioBlob, recordingTitle]);

  // Save logic — wallet-owned provenance and optional marketplace listing.
  const { isSaving, saveRecording } = useRecordingSave({
    duration,
    onToast: (msg, type) => { setToastMessage(msg); setToastType(type); },
  });

  const handleOpenTool = useCallback(
    (tool: "voice" | "clone" | "dub" | "script" | "insights" | "memory", versionId?: string) => {
      if (versionId) {
        const version = getVersion(versionId);
        if (!version) {
          console.error(`Version ${versionId} not found`);
          return;
        }
        setActiveVersion(versionId);
      }
      setActiveTool(tool);
    },
    [getVersion, setActiveVersion]
  );

  // Main save handler
  const handleSaveSelectedVersions = useCallback(async () => {
    if (!audioBlob) return;

    const versionsToSave = selectedVersionIds.size;
    if (versionsToSave === 0) {
      setToastType("error");
      setToastMessage("Please select at least one version to save");
      return;
    }

    // Authenticated upload is required before pinning contributor audio. Sign-in
    // is attempted lazily so browsing/recording remain ungated.
    if (!isAuthenticated) {
      try {
        await signIn();
      } catch {
        setToastType("error");
        setToastMessage("Sign-in failed. Please try again.");
        return;
      }
    }


    if (listOnMarketplace) {
      const selectedVersions = [...selectedVersionIds]
        .map((versionId) => getVersion(versionId))
        .filter(Boolean);
      if (!selectedVersions.some((version) => version?.source === "original")) {
        setToastType("error");
        setToastMessage("Marketplace licensing applies only to the original recording; include the original version or turn listing off for transformed versions");
        return;
      }
      if (!licenseConsent) {
        setToastType("error");
        setToastMessage("Confirm voice ownership and license consent before marketplace listing");
        return;
      }
      if (licensePermittedUses.length === 0) {
        setToastType("error");
        setToastMessage("Select at least one permitted use before marketplace listing");
        return;
      }
      const parsedPrice = Number(marketplacePrice);
      if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        setToastType("error");
        setToastMessage("Enter a positive license price in USDC");
        return;
      }
    }

    try {
      const results: SaveResult[] = [];

      // Save selected versions from ledger
      for (const versionId of selectedVersionIds) {
        const version = getVersion(versionId);
        if (!version) continue;

        try {
          const displayTitle =
            version.source === "original" && recordingTitle.trim()
              ? recordingTitle.trim()
              : version.label;
          const result = await saveRecording(version.blob, {
            title: displayTitle,
            description:
              version.metadata.transformChain.length > 0
                ? `${
                    version.label
                  }\nTransformations: ${version.metadata.transformChain.join(
                    " → "
                  )}\n${recordingDescription}`
                : recordingDescription || version.label,
            isPublic: true,
            tags: [
              ...version.metadata.transformChain,
              version.metadata.language || "",
              version.metadata.voiceId || "",
              ...recordingTags,
            ].filter(Boolean),
            analysis: version.source === "original" ? recordingAnalysis || undefined : undefined,
            marketplace: {
              enabled: listOnMarketplace && version.source === "original",
              priceUSDC: marketplacePrice,
              isExclusive: marketplaceExclusive,
            },
            licenseTerms: listOnMarketplace && version.source === "original"
              ? buildContributorLicenseTerms({
                  licenseType: marketplaceExclusive ? "exclusive" : "non-exclusive",
                  permittedUses: licensePermittedUses,
                })
              : undefined,
            isAgentContent: false,
            category: "general",
            x402Price: "0",
            durationMs: Math.round(version.metadata.duration * 1000),
          });

          results.push({
            type: version.source,
            success: true,
            error: null,
            ipfsHash: result.ipfsHash,
            marketplaceError: result.marketplaceError,
          });
        } catch (err) {
          results.push({
            type: version.source,
            success: false,
            error: err instanceof Error ? err.message : "Unknown error",
            ipfsHash: "",
            marketplaceError: undefined,
          });
        }
      }

      const successCount = results.filter((r) => r.success).length;
      const failCount = results.filter((r) => !r.success).length;

      const marketplaceFailureCount = results.filter(
        (r) => r.success && r.marketplaceError
      ).length;
      if (successCount > 0) {
        setToastType(marketplaceFailureCount > 0 ? "error" : "success");
        setToastMessage(
          `${successCount} version${
            successCount > 1 ? "s" : ""
          } saved successfully!${
            marketplaceFailureCount > 0
              ? ` ${marketplaceFailureCount} marketplace listing${
                  marketplaceFailureCount > 1 ? "s" : ""
                } failed; provenance was still saved.`
              : ""
          }`
        );

        if (onRecordingComplete && audioBlob) {
          onRecordingComplete(audioBlob, duration);
        }
      }

      if (failCount > 0) {
        setToastType("error");
        setToastMessage(
          `${failCount} version${failCount > 1 ? "s" : ""} failed to save`
        );
      }

    } catch (error) {
      console.error("Error saving recordings:", error);
      setToastType("error");
      setToastMessage("Error saving recordings");
    }
  }, [
    audioBlob,
    selectedVersionIds,
    recordingTitle,
    duration,
    isAuthenticated,
    onRecordingComplete,
    recordingDescription,
    recordingTags,
    listOnMarketplace,
    marketplacePrice,
    marketplaceExclusive,
    licenseConsent,
    licensePermittedUses,
    recordingAnalysis,
    signIn,
    getVersion,
    saveRecording,
  ]);

  return (
    <div className="max-w-2xl mx-auto lr-legacy-inset">
      {/* Header */}
      <div className="text-center mb-8 relative">
        <div className="absolute top-0 right-0 sm:right-4 flex justify-end">
        </div>

        <h2 className="text-3xl font-bold text-white mb-2">
          Voice Recording Studio
        </h2>
        <p className="text-gray-400">
          {isRecording
            ? isPaused
              ? "Recording paused"
              : "Recording in progress..."
            : showSaveOptions
            ? "Recording complete"
            : "Ready to start recording"}
        </p>
      </div>

      {/* Core Components */}
      <DurationDisplay duration={duration} isRecording={isRecording} />
      <WaveformVisualization
        waveformData={waveformData}
        isRecording={isRecording}
      />
      <RecordingControls
        isRecording={isRecording}
        isLoading={isLoading}
        isPaused={isPaused}
        showSaveOptions={showSaveOptions}
        onStartRecording={handleStartRecording}
        onPauseResume={handlePauseResume}
        onStopRecording={handleStopRecording}
        onCancelRecording={handleCancelRecording}
      />

      {/* Studio Hub — audio preview + settings sidebar */}
      {!isRecording && (audioBlob || versions.length > 0) && (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="flex items-center justify-between pb-6" style={{ borderBottom: "1px solid var(--lr-night-line)" }}>
            <div className="text-left">
              <h3
                key={isAdvancedMode ? "lab" : "saved"}
                className="text-2xl font-black text-white tracking-tight uppercase"
              >
                {isAdvancedMode ? "Advanced Tools" : "Recording Saved"}
              </h3>
              <p
                key={isAdvancedMode ? "lab" : "preview"}
                className="text-sm text-gray-400"
              >
                {isAdvancedMode
                  ? "Optional analysis, evidence, transformation, and version tools"
                  : "Preview, title, license, and save your recording"}
              </p>
            </div>
            
            <button 
              onClick={() => setIsAdvancedMode(!isAdvancedMode)}
              className={`group relative px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest transition-all ${
                isAdvancedMode
                  ? "bg-purple-600 text-white shadow-lg shadow-purple-900/40"
                  : "text-zinc-400 hover:text-white"
              }`}
              style={isAdvancedMode ? undefined : { background: "var(--lr-night-raised)" }}
              aria-expanded={isAdvancedMode}
            >
              <span className="flex items-center gap-2">
                {isAdvancedMode ? "Advanced Tools" : "Show Studio Tools"}
              </span>
              
              {!isAdvancedMode && (
                <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-48 bg-black/90 border border-white/10 p-2 rounded text-[10px] lowercase text-zinc-400 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 normal-case">
                  Unlock optional analysis, evidence, transformation, dubbing, and version-management tools.
                  <div className="absolute bottom-[-4px] left-1/2 -translate-x-1/2 w-2 h-2 bg-black border-r border-b border-white/10 rotate-45" />
                </div>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6">
            <div
              className="space-y-6 transition-all duration-500 ease-in-out"
            >
              <AudioPreview
                previewUrl={activePreviewUrl || previewUrl}
                audioBlob={activeVersion?.blob || audioBlob}
                formatFileSize={formatFileSize}
              />

              <div className="lr-legacy-inset">
                <RecordingTitle
                  recordingTitle={recordingTitle}
                  onTitleChange={setRecordingTitle}
                  listOnMarketplace={listOnMarketplace}
                  onListOnMarketplaceChange={setListOnMarketplace}
                  marketplacePrice={marketplacePrice}
                  onMarketplacePriceChange={setMarketplacePrice}
                  marketplaceExclusive={marketplaceExclusive}
                  onMarketplaceExclusiveChange={setMarketplaceExclusive}
                  licenseConsent={licenseConsent}
                  onLicenseConsentChange={setLicenseConsent}
                  licensePermittedUses={licensePermittedUses}
                  onLicensePermittedUsesChange={setLicensePermittedUses}
                  humanityCertificateBadge={recordingAnalysis?.humanityCertificate?.badge || null}
                  marketplaceAvailable={Boolean(VOICE_LICENSE_MARKET_ADDRESS)}
                />
              </div>
            </div>
          </div>

          {isAdvancedMode && (
              <div
                className="pt-6"
                style={{ borderTop: "1px solid var(--lr-night-line)" }}
              >
                <VersionSelection
                  versions={versions}
                  activeVersionId={activeVersionId}
                  selectedVersionIds={selectedVersionIds}
                  onSelectedVersionIdsChange={setSelectedVersionIds}
                  onSetActive={setActiveVersion}
                  onDeleteVersion={deleteVersion}
                  onOpenTool={handleOpenTool}
                />
              </div>
            )}

          {/* Active Tool Panel (Tool Deck) */}
          {activeTool && isAdvancedMode && (
            <>
              {/* Mobile Backdrop */}
              <div
                className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden animate-in fade-in duration-300"
                onClick={() => setActiveTool(null)}
              />

              <div className="fixed bottom-0 left-0 right-0 z-50 p-4 rounded-t-3xl max-h-[85vh] overflow-y-auto md:static md:p-0 md:py-8 md:max-h-none md:overflow-visible md:rounded-none animate-in slide-in-from-bottom-full md:slide-in-from-bottom-4 duration-500 ease-out-expo" style={{ background: "var(--lr-night)", borderTop: "1px solid var(--lr-night-line)" }}>
                <div className="flex items-center justify-between mb-6 sticky top-0 z-10 py-2 -mt-2 md:mt-0 md:py-0" style={{ background: "var(--lr-night)" }}>
                  <h3 className="text-xl font-bold text-white flex items-center gap-2">
                    {activeTool === "voice" && "Voice Transform"}
                    {activeTool === "clone" && "Contributor Clone"}
                    {activeTool === "dub" && "Global Dubbing"}
                    {activeTool === "script" && "Transcript & Edit"}
                    {activeTool === "insights" && "Analyze & archive evidence"}
                    {activeTool === "memory" && "Evidence archive"}
                  </h3>
                  <button
                    onClick={() => setActiveTool(null)}
                    className="p-2 rounded-full text-gray-400 hover:text-white transition-colors md:p-0 md:rounded-none md:text-sm" style={{ background: "var(--lr-night-raised)" }}
                  >
                    <span className="hidden md:inline">Close Panel</span>
                    <span className="md:hidden">✕</span>
                  </button>
                </div>

                {activeTool === "voice" && (
                  <Suspense fallback={<PanelLoadingFallback />}>
                    <AIVoicePanel
                      voicesFree={voicesFree}
                      selectedVoiceFree={selectedVoiceFree}
                      isLoadingVoicesFree={isLoadingVoicesFree}
                      isGeneratingFree={isGeneratingFree}
                      canUseAIVoice={canUseAIVoice}
                      versions={versions}
                      activeVersionId={activeVersionId}
                      remainingQuota={remainingQuota}
                      WEEKLY_AI_VOICE_LIMIT={
                        useFreemiumStore.getState().WEEKLY_AI_VOICE_LIMIT
                      }
                      onVoicesFreeChange={setVoicesFree}
                      onSelectedVoiceFreeChange={setSelectedVoiceFree}
                      onLoadingVoicesFreeChange={setLoadingVoicesFree}
                      onGeneratingFreeChange={setGeneratingFree}
                      onIncrementAIVoiceUsage={incrementAIVoiceUsage}
                      onToastMessage={setToastMessage}
                      onToastType={setToastType}
                      onAddVersion={addVersion}
                      onSetSelectedVersionIds={setSelectedVersionIds}
                    />
                  </Suspense>
                )}

                {activeTool === "clone" && (
                  <Suspense fallback={<PanelLoadingFallback />}>
                    <ContributorClonePanel
                      audioBlob={activeVersion?.blob || audioBlob}
                      durationSeconds={activeVersion?.metadata.duration || duration / 1000}
                      defaultName={recordingTitle || activeVersion?.label}
                      contributorAddress={address}
                      onToastMessage={setToastMessage}
                      onToastType={setToastType}
                    />
                  </Suspense>
                )}

                {activeTool === "dub" && (
                  <Suspense fallback={<PanelLoadingFallback />}>
                    <DubbingPanel
                      versions={versions}
                      activeVersionId={activeVersionId}
                      onAddVersion={addVersion}
                      onDubbingComplete={() => {
                        setSelectedVersionIds((prev) => {
                          const updated = new Set(prev);
                          const newVersionIds = versions.map((v) => v.id);
                          const lastId = newVersionIds[newVersionIds.length - 1];
                          if (lastId) updated.add(lastId);
                          return updated;
                        });
                      }}
                    />
                  </Suspense>
                )}

                {activeTool === "script" && activeVersion && (
                  <Suspense fallback={<PanelLoadingFallback />}>
                    <TranscriptComposer
                      previewUrl={activePreviewUrl || ""}
                      durationSeconds={activeVersion.metadata.duration}
                      audioBlob={activeVersion.blob}
                      initialTemplateId={initialTranscriptTemplateId}
                      autoFocus={true}
                      languageHint={activeVersion.metadata.language || "en"}
                    />
                  </Suspense>
                )}

                {activeTool === "insights" && (
                  <StudioInsightsPanel
                    audioBlob={activeVersion?.blob || audioBlob}
                    onApplyInsights={handleApplyInsights}
                    isVisible={true}
                    ownerAddress={address}
                    isAuthenticated={isAuthenticated}
                    isAuthenticating={isAuthenticating}
                    onRequireAuth={signIn}
                  />
                )}

                {activeTool === "memory" && (
                  <Suspense fallback={<PanelLoadingFallback />}>
                    <ArkivMemoryExplorer
                      ownerAddress={address}
                      onAnalyze={() => setActiveTool("insights")}
                    />
                  </Suspense>
                )}
              </div>
            </>
          )}

          <div className="pt-6" style={{ borderTop: "1px solid var(--lr-night-line)" }}>
            <ActionButtons
              recordingTitle={recordingTitle}
              isSaving={isSaving}
              handleDownload={handleDownload}
              handleSaveSelectedVersions={handleSaveSelectedVersions}
              setToastType={setToastType}
              setToastMessage={setToastMessage}
            />

            <div className="lr-legacy-inset mt-6 flex items-center justify-between">
              <p className="text-sm text-gray-400">Ready to start fresh?</p>
              <button
                onClick={() => {
                  cancelRecording();
                }}
                className="px-4 py-2 rounded-lg bg-red-900/20 text-red-400 text-sm border border-red-900/30 hover:bg-red-900/30 transition-all"
              >
                New Project
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Display */}
      {error && (
        <div className="lr-card mt-4" role="alert">
          <p className="lr-error-text" style={{ margin: 0 }}>{error}</p>
        </div>
      )}

      {/* Toast Notification */}
      <ToastNotification
        message={toastMessage}
        type={toastType}
        onTimeout={() => setToastMessage(null)}
      />
    </div>
  );
}
