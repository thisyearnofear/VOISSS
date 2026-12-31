"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Ticker — the market breathing.
 *
 * A phosphor HUD strip for static protocol facts. It must not synthesize
 * transactions or imply live marketplace volume. If a real auditable activity
 * feed exists later, replace these capability facts with actual events.
 */

type Tick = {
  id: string;
  mono: string;
  text: string;
  href?: string;
};

const STATIC_SEED: Tick[] = [
  { id: "1", mono: "VOCALIZE", text: "POST /api/agents/vocalize · metered per character · x402 v1", href: "/developers" },
  { id: "2", mono: "LICENSE", text: "Contributor license purchases execute VoiceLicenseMarket on Base", href: "/marketplace" },
  { id: "3", mono: "EVIDENCE", text: "Manifests and receipts record rights status, audio hashes, and payment evidence", href: "/developers" },
  { id: "4", mono: "RIGHTS", text: "Provider terms and contributor licenses are labeled separately", href: "/marketplace" },
  { id: "5", mono: "MATCH", text: "Brief → archetype → ranked reasons → inspect before use", href: "/" },
];

export default function Ticker() {
  const [ticks, setTicks] = useState<Tick[]>(STATIC_SEED);
  const pathname = usePathname();
  const isMarketplace = pathname?.startsWith("/marketplace");
  // Poll catalog stats to keep ticker honest — if voices grow, we whisper it
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch("/api/marketplace/voices", { cache: "no-store" });
        const j = await res.json().catch(() => null);
        const voices: unknown[] = j?.data?.voices;
        if (!cancelled && Array.isArray(voices) && voices.length) {
          const count = voices.length;
          // Inject a live count tick quietly without duplicating
          setTicks((prev) => {
            if (prev.some((t) => t.mono === "COUNT")) return prev;
            const live: Tick = {
              id: "count",
              mono: "COUNT",
              text: `${count} catalog voices currently returned by the marketplace API`,
              href: "/marketplace",
            };
            return [live, ...prev.slice(0, 7)];
          });
        }
      } catch {}
    };
    poll();
    const id = setInterval(poll, 45_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  // Duplicate for seamless marquee loop — 2× array
  const loop = [...ticks, ...ticks];

  if (isMarketplace) return null;

  return (
    <div
      className="voisss-ticker relative z-[61] hidden sm:flex h-7 items-center overflow-hidden border-b border-white/[0.06] bg-[#0A0E1A] text-white"
      aria-label="Protocol facts"
      aria-live="off"
      tabIndex={-1}
    >
      {/* LIVE dot + mono label — fixed left, not scrolling */}
      <div className="shrink-0 flex items-center gap-2 pl-3 pr-3 border-r border-white/10 bg-[#0A0E1A]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#D6FF2A] shadow-[0_0_8px_rgba(214,255,42,0.8)] animate-pulse" />
          <span className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#D6FF2A]">SIGNAL</span>
        </span>
        <span className="hidden lg:inline font-mono text-[10px] tracking-wide text-white/60">rights evidence · Base 8453</span>
      </div>

      {/* scrolling strip — hover/focus to pause so inspectability matches promise */}
      <div className="relative flex-1 overflow-hidden">
        <div className="voisss-ticker-track flex w-max items-center gap-8 pr-8">
          {loop.map((t, i) => (
            <Link
              key={`${t.id}-${i}`}
              href={t.href ?? "/marketplace"}
              aria-label={`${t.mono}: ${t.text}`}
              className="inline-flex items-center gap-2 font-mono text-[11px] leading-none whitespace-nowrap text-white/85 hover:text-[#EAFF6A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6FF2A] focus-visible:ring-offset-0 rounded-sm"
            >
              <span className="rounded-sm border border-white/10 bg-white/[0.06] px-1.5 py-0.5 text-[9px] font-bold tracking-[0.14em] text-white/80">
                {t.mono}
              </span>
              <span>{t.text}</span>
            </Link>
          ))}
        </div>
      </div>

      {/* fade edges + scanline */}
      <div className="pointer-events-none absolute inset-y-0 left-[88px] right-0 bg-gradient-to-r from-[#0A0E1A] via-transparent to-[#0A0E1A] opacity-[0.08]" aria-hidden />
      <div className="pointer-events-none absolute inset-0 voisss-ticker-scan" aria-hidden />
    </div>
  );
}
