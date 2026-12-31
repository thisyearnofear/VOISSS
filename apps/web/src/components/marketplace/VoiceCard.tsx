"use client";

import { useState } from "react";
import Link from "next/link";
import { generateVoiceFingerprint } from "@/utils/voice-fingerprint";
import { pulseVoice } from "@/lib/terrain-bus";
import {
  useListeningPlayback,
  useListeningRoom,
} from "@/contexts/ListeningRoomContext";
import type { ListeningTrack } from "@/lib/listening-player";

interface VoiceCardProps {
  voice: {
    id: string;
    contractVoiceId?: string;
    contributorAddress: string;
    price: string;
    licenseType: "exclusive" | "non-exclusive";
    voiceProfile: {
      tone?: string;
      pitch?: string;
      language?: string;
      accent?: string;
      tags?: string[];
    };
    source?: "platform";
    stats: {
      views: number;
      purchases: number;
      usageCount: number;
    };
    reputation?: {
      trustScore: number;
      reputation: number;
      threatLevel: "green" | "yellow" | "orange" | "red";
    };
    metadata?: {
      title?: string;
    };
    sampleUrl?: string;
    trust?: {
      badge: string;
      status: "verified" | "review" | "provenance";
      details: string;
    };
  };
  onPurchase?: (voiceId: string) => void;
  onPreview?: (voiceId: string) => void;
  archetype?: string;
}

export function VoiceCard({ voice, onPurchase, onPreview, archetype }: VoiceCardProps) {
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [synthUrl, setSynthUrl] = useState<string | null>(null);
  const { player } = useListeningRoom();
  const playback = useListeningPlayback();

  const priceUSDC = (parseInt(voice.price, 10) / 1_000_000).toFixed(2);
  const fingerprintSvg = generateVoiceFingerprint(voice.id);
  const title = voice.metadata?.title || voice.voiceProfile.tone || "Voice";

  // The card's preview is a shared-player sample track — audible in the card
  // *and* the persistent player bar, so two cards can never overlap. The
  // synthesized fallback (no sampleUrl) reuses the same track id once its
  // object URL resolves.
  const previewTrack: ListeningTrack | null =
    voice.sampleUrl || synthUrl
      ? {
          id: `sample:${voice.id}`,
          url: (voice.sampleUrl || synthUrl) as string,
          title,
          subtitle: voice.voiceProfile.accent || undefined,
          kind: "sample",
        }
      : null;
  const isCurrent = previewTrack !== null && playback.track?.id === previewTrack.id;
  const isPlaying = isCurrent && playback.status === "playing";
  const isLoading = isCurrent && playback.status === "loading";

  const handlePlaySample = async () => {
    if (previewTrack) {
      const started = await player.toggle(previewTrack).catch(() => false);
      if (started) {
        // Previews lift the marketplace VoiceTerrain — single shared pulse,
        // no per-card analyser. The terrain's own 1.2s decay settles it.
        pulseVoice("lift");
        onPreview?.(voice.id);
      }
      return;
    }

    try {
      setIsLoadingSample(true);

      const response = await fetch("/api/agents/vocalize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: `Hello, this is a preview of the ${
            voice.voiceProfile.tone || "VOISSS"
          } voice. Secure, licensed, and ready for your AI agent.`,
          voiceId: voice.contractVoiceId || voice.id,
          preview: true,
          archetype,
        }),
      });

      // Preview responses stream audio/mpeg directly; errors stay JSON.
      let audioUrl: string | undefined;
      if (response.headers.get("content-type")?.includes("audio")) {
        if (response.ok) audioUrl = URL.createObjectURL(await response.blob());
      } else {
        const data = await response.json();
        if (data.success) audioUrl = data.data?.audioUrl;
      }

      if (audioUrl) {
        // Cache the synthesized URL so the shared track above resolves to it;
        // playback then flows through the player bar like any sample.
        setSynthUrl((prev) => {
          if (prev?.startsWith("blob:") && prev !== audioUrl) {
            URL.revokeObjectURL(prev);
          }
          return audioUrl;
        });
        const started = await player
          .toggle({
            id: `sample:${voice.id}`,
            url: audioUrl,
            title,
            subtitle: voice.voiceProfile.accent || undefined,
            kind: "sample",
          })
          .catch(() => false);
        if (started) {
          pulseVoice("lift");
          onPreview?.(voice.id);
        }
      } else {
        console.error("Failed to generate preview: HTTP", response.status);
        alert(
          "Preview generation requires a playable sample URL or a valid synthesis voice ID."
        );
      }
    } catch (error) {
      console.error("Error playing sample:", error);
    } finally {
      setIsLoadingSample(false);
    }
  };

  const handlePurchase = () => {
    if (onPurchase) {
      onPurchase(voice.id);
    }
  };

  return (
    <div className="bg-[#1A1A1A] border border-[#2A2A2A] rounded-xl p-5 hover:border-[#3A3A3A] transition-all group">
      <div
        className="mb-4 rounded-lg overflow-hidden flex items-center justify-center bg-black/40 border border-white/5 py-6"
        dangerouslySetInnerHTML={{ __html: fingerprintSvg }}
      />

      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-bold text-lg text-white group-hover:text-blue-400 transition-colors">
            {voice.metadata?.title || `${voice.voiceProfile.tone || "Professional"} Voice`}
          </h3>
          <span
            className={`text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded-md ${
              voice.licenseType === "exclusive"
                ? "bg-purple-500/10 text-purple-400 border border-purple-500/20"
                : "bg-blue-500/10 text-blue-400 border border-blue-500/20"
            }`}
          >
            {voice.licenseType}
          </span>
        </div>

        <div className="text-sm text-zinc-500 space-y-2 font-medium">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 bg-zinc-700 rounded-full" />
            {voice.voiceProfile.language || "English"} •{" "}
            {voice.voiceProfile.accent || "Neutral"}
          </div>
          {voice.trust && (
            <div className="flex items-start gap-2">
              <span
                className={`mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                  voice.trust.status === "verified"
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/20"
                    : voice.trust.status === "review"
                    ? "bg-amber-500/15 text-amber-300 border border-amber-500/20"
                    : "bg-cyan-500/15 text-cyan-300 border border-cyan-500/20"
                }`}
              >
                {voice.trust.badge}
              </span>
              <span className="text-xs leading-relaxed text-zinc-500">
                {voice.trust.details}
              </span>
            </div>
          )}
        </div>

        {voice.voiceProfile.tags && voice.voiceProfile.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {voice.voiceProfile.tags.map((tag, idx) => (
              <span
                key={idx}
                className="text-[10px] uppercase tracking-tighter bg-zinc-900 text-zinc-400 px-2 py-0.5 rounded border border-white/5"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Stats row — only the metrics that help a buyer decide */}
      <div className="grid grid-cols-3 gap-2 mb-5 py-3 border-y border-white/5">
        <div className="text-center">
          <div className="text-xs font-bold text-white">
            {voice.stats.usageCount.toLocaleString()}
          </div>
          <div className="text-[10px] text-zinc-600 uppercase">Reported uses</div>
        </div>
        <div className="text-center">
          <div className="text-xs font-bold text-white">
            {voice.stats.purchases}
          </div>
          <div className="text-[10px] text-zinc-600 uppercase">License sales</div>
        </div>
        <div className="text-center">
          <div className="text-xs font-bold text-white">
            {voice.stats.views}
          </div>
          <div className="text-[10px] text-zinc-600 uppercase">Views</div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        {voice.source === "platform" ? (
          <div className="text-sm font-bold text-white">
            Pay-per-use
            <span className="text-[10px] font-normal text-zinc-600 ml-1">via API</span>
          </div>
        ) : (
          <div className="text-xl font-bold text-white">
            <span className="text-zinc-500 text-xs font-normal mr-1">$</span>
            {priceUSDC}
            <span className="text-[10px] font-normal text-zinc-600 ml-1">one-time license</span>
          </div>
        )}

        <div className="flex gap-2">
          <button
            onClick={handlePlaySample}
            disabled={isLoadingSample}
            className={`px-3 py-2 text-xs font-bold uppercase tracking-wider border rounded-lg transition-all ${
              isPlaying
                ? "bg-white text-black border-white"
                : "border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-white"
            } disabled:opacity-50`}
            aria-label={
              !voice.sampleUrl && !synthUrl && !isLoadingSample
                ? `${title} — preview synthesizes on first play`
                : isLoading
                  ? `Cancel loading ${title}`
                  : isPlaying
                    ? `Pause ${title}`
                    : `Play ${title}`
            }
          >
            {isLoadingSample || isLoading ? (
              <div className="w-4 h-4 border-2 border-zinc-500 border-t-transparent rounded-full animate-spin" />
            ) : isPlaying ? (
              "Stop"
            ) : (
              "Preview"
            )}
          </button>

          <Link
            href={`/generate?voiceId=${encodeURIComponent(voice.contractVoiceId || voice.id)}`}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-purple-600 text-white rounded-lg hover:bg-purple-500 shadow-lg shadow-purple-900/20 transition-all text-center"
          >
            Try in demo
          </Link>

          <Link
            href={`/marketplace/voices/${voice.id}`}
            className="px-3 py-2 text-xs font-bold uppercase tracking-wider border border-zinc-700 text-zinc-400 rounded-lg hover:border-purple-500 hover:text-purple-300 transition-all"
          >
            Details
          </Link>

          {onPurchase && (
            <button
              onClick={handlePurchase}
              className="px-3 py-2 text-xs font-bold uppercase tracking-wider border border-zinc-700 text-zinc-400 rounded-lg hover:border-zinc-500 hover:text-white transition-all"
            >
              License
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
