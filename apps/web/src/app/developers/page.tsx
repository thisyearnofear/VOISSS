"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Check, Copy, Loader2, Mic, Pause, Play } from "lucide-react";
import TerrainBand from "@/components/marketplace/TerrainBand";
import { Badge, Button, Chip, Disclosure, Notice } from "@/components/ui";
import {
  useListeningPlayback,
  useListeningRoom,
} from "@/contexts/ListeningRoomContext";
import { useVoiceCatalog } from "@/hooks/useVoiceCatalog";
import { useVoicePreview } from "@/hooks/useVoicePreview";
import { previewRequestBody } from "@/lib/listening-preview";
import { DEMO_VOICES, voiceDisplayName } from "@/lib/voice-detail";
import { voiceMetaLine } from "@/components/listening/VoiceAuditionRow";

const DEFAULT_TEXT =
  "Your agent can speak with rights-evidenced voices. One POST — metered per character, with a license receipt.";

const linkStyle: CSSProperties = {
  color: "var(--lr-accent)",
  minHeight: "44px",
  display: "inline-flex",
  alignItems: "center",
};

const QUICKSTART_SNIPPETS = [
  {
    id: "curl",
    name: "Preview cURL",
    icon: "⎈",
    code: `# Free browser preview — response body is audio/mpeg, not JSON.
curl -X POST https://voisss.famile.xyz/api/agents/vocalize \\
  -H "Content-Type: application/json" \\
  --output voisss-preview.mp3 \\
  -d '{
    "text": "AI agents need auditable voice rights.",
    "voiceId": "21m00Tcm4TlvDq8ikWAM",
    "preview": true
  }'`,
  },
  {
    id: "fetch",
    name: "Paid TypeScript",
    icon: "◆",
    code: `// VOISSS currently serves x402 v1. Use x402-fetch@1 for automatic retries.
// npm install x402-fetch viem
import { createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base } from "viem/chains";
import { wrapFetchWithPayment } from "x402-fetch";

const account = privateKeyToAccount(process.env.AGENT_PRIVATE_KEY as \`0x\${string}\`);
const wallet = createWalletClient({ account, chain: base, transport: http() });
const fetchWithPay = wrapFetchWithPayment(fetch, wallet);

const response = await fetchWithPay(
  "https://voisss.famile.xyz/api/agents/vocalize",
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: "Your agent can speak with a license receipt.",
      voiceId: "21m00Tcm4TlvDq8ikWAM",
      agentAddress: account.address,
    }),
  }
);

if (!response.ok) throw new Error(await response.text());
const { data } = await response.json();
console.log(data.audioUrl);
console.log(data.license?.receipt?.provenance?.receiptHash);`,
  },
  {
    id: "langchain",
    name: "LangChain",
    icon: "🦜",
    code: `import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";
// Reuse the paid fetchWithPay client from the TypeScript snippet.

export const speakTool = new DynamicStructuredTool({
  name: "speak",
  description: "Say text aloud and return audio plus license evidence",
  schema: z.object({ text: z.string() }),
  func: async ({ text }) => {
    const res = await fetchWithPay(
      "https://voisss.famile.xyz/api/agents/vocalize",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          voiceId: "21m00Tcm4TlvDq8ikWAM",
          agentAddress: account.address,
        }),
      }
    );
    if (!res.ok) throw new Error(await res.text());
    const { data } = await res.json();
    return JSON.stringify({
      audioUrl: data.audioUrl,
      receiptHash: data.license?.receipt?.provenance?.receiptHash,
    });
  },
});`,
  },
  {
    id: "eliza",
    name: "Eliza",
    icon: "🤖",
    code: `// Eliza action using the same x402-enabled fetchWithPay client.
const generateSpeechAction = {
  name: "GENERATE_SPEECH",
  handler: async (runtime, message) => {
    const response = await fetchWithPay(
      "https://voisss.famile.xyz/api/agents/vocalize",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: message.content.text,
          voiceId: "21m00Tcm4TlvDq8ikWAM",
          agentAddress: runtime.agentId,
        }),
      }
    );
    if (!response.ok) throw new Error(await response.text());
    return response.json();
  },
};`,
  },
];

/** Token-styled code block with a header row and copy control. */
function CodeBlock({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="lr-code">
      <div className="lr-code-head">
        <span>{label}</span>
        <button
          type="button"
          className="lr-code-copy"
          aria-label={`Copy ${label} snippet`}
          onClick={() => {
            navigator.clipboard
              .writeText(code)
              .then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              })
              .catch(() => {});
          }}
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5" aria-hidden /> Copied
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" aria-hidden /> Copy
            </>
          )}
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

export default function DevelopersPage() {
  const { player } = useListeningRoom();
  const playback = useListeningPlayback();
  const { query, voices } = useVoiceCatalog();
  const generationVoices = useMemo(
    () => voices.filter((voice) => voice.source === "platform"),
    [voices]
  );
  const [voiceId, setVoiceId] = useState("");
  const [text, setText] = useState(DEFAULT_TEXT);
  const [activeTab, setActiveTab] = useState(QUICKSTART_SNIPPETS[0].id);

  // Real catalog voices; the curated demo voice keeps the panel usable when
  // the catalog is unreachable.
  const selectedVoice =
    generationVoices.find((v) => v.id === voiceId) ??
    generationVoices[0] ??
    DEMO_VOICES["demo-rachel"];

  const {
    generate,
    clearResult,
    generating,
    error,
    audioUrl,
    audioIsBlob,
    generationsLeft,
    allowanceReady,
    resultTrack,
  } = useVoicePreview(selectedVoice, voiceDisplayName(selectedVoice));

  const resultPlaying =
    resultTrack !== null &&
    playback.track?.id === resultTrack.id &&
    playback.status === "playing";

  const activeSnippet =
    QUICKSTART_SNIPPETS.find((s) => s.id === activeTab) ??
    QUICKSTART_SNIPPETS[0];

  // The exact call the live preview makes — the bridge from try → integrate.
  const lastCallSnippet = [
    'fetch("/api/agents/vocalize", {',
    '  method: "POST",',
    '  headers: { "Content-Type": "application/json" },',
    `  body: JSON.stringify(${JSON.stringify(previewRequestBody(text, selectedVoice), null, 2).split("\n").join("\n  ")}),`,
    "});",
  ].join("\n");

  return (
    <main id="listening-main">
      <div className="lr-wrap" style={{ paddingBottom: "var(--lr-space-2xl)" }}>
        <nav className="lr-breadcrumb" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden>/</span>
          <span aria-current="page">Developers</span>
        </nav>

        <header
          className="lr-discover-head"
          style={{ paddingTop: "var(--lr-space-md)" }}
        >
          <h1
            className="lr-h1"
            style={{ fontSize: "clamp(2.2rem, 4vw, 3.4rem)" }}
          >
            Give your agent a voice.
          </h1>
          <p className="lr-lede">
            One POST. Voice generation with machine-readable license evidence,
            metered per character and settled on Base.
          </p>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "0.5rem",
              marginTop: "1rem",
            }}
          >
            <Badge>x402 v1 · metered per character</Badge>
            <Badge>License manifest + receipt</Badge>
            <Badge>Provider rights explicitly labeled</Badge>
          </div>
        </header>

        {/* The shared signal field — the preview below wakes it. */}
        <div
          className="lr-legacy-inset"
          style={{ padding: 0, overflow: "hidden" }}
        >
          <TerrainBand
            eyebrow="Signal"
            readyLabel="Idle — run a preview to wake it"
            heightClass="h-[128px] sm:h-[148px]"
          />
        </div>

        {/* Tier 0 — a working request, not a promise. */}
        <section
          className="lr-audition"
          style={{ marginTop: "var(--lr-space-lg)" }}
          aria-label="Try a real request"
        >
          <div className="lr-audition-head">
            <h2>Make a real request</h2>
            <span role="status">
              {allowanceReady && generationsLeft > 0
                ? `${generationsLeft} free preview${generationsLeft !== 1 ? "s" : ""} left`
                : allowanceReady
                  ? "Preview limit reached"
                  : "…"}
            </span>
          </div>

          <div style={{ display: "grid", gap: "0.75rem" }}>
            <div>
              <label htmlFor="dev-voice" className="lr-label">
                Voice
              </label>
              <select
                id="dev-voice"
                className="lr-select"
                value={selectedVoice.id}
                onChange={(e) => {
                  setVoiceId(e.target.value);
                  clearResult();
                }}
                disabled={generating || query.isLoading}
              >
                {query.isLoading && <option>Loading voices…</option>}
                {!query.isLoading && generationVoices.length === 0 && (
                  <option value={DEMO_VOICES["demo-rachel"].id}>
                    Rachel — demo voice
                  </option>
                )}
                {generationVoices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {voiceDisplayName(v)}
                    {voiceMetaLine(v) ? ` — ${voiceMetaLine(v)}` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dev-script" className="lr-label">
                Text
              </label>
              <textarea
                id="dev-script"
                className="lr-textarea"
                rows={3}
                maxLength={500}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  clearResult();
                }}
                disabled={generating}
              />
            </div>
          </div>

          {error && (
            <p
              className="lr-error-text"
              role="status"
              style={{ marginTop: "0.75rem" }}
            >
              {error}
            </p>
          )}

          {generationsLeft > 0 ? (
            <>
              <div style={{ marginTop: "1rem" }}>
                <Button
                  onClick={() => void generate(text)}
                  disabled={!allowanceReady || generating || !text.trim()}
                >
                  {generating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
                      <span>Generating…</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4" aria-hidden />
                      <span>Run a free preview</span>
                    </>
                  )}
                </Button>
              </div>
              <p className="lr-quiet">
                No key, no wallet · up to 500 characters · shares the workspace
                preview budget
              </p>
            </>
          ) : (
            <Notice style={{ marginTop: "1rem" }}>
              <p style={{ margin: 0, fontWeight: 600, color: "var(--lr-ink)" }}>
                Preview limit reached
              </p>
              <p style={{ margin: "0.4rem 0 0.75rem" }}>
                Browser previews are used up. The snippets below are the same
                call with your own key and wallet.
              </p>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                <Link href="/marketplace" className="lr-btn lr-btn-ghost">
                  Browse voices
                </Link>
                <Link href="/generate" className="lr-btn lr-btn-ghost">
                  Open the workspace
                </Link>
              </div>
            </Notice>
          )}

          {audioUrl && resultTrack && (
            <div className="lr-result">
              <p style={{ margin: 0, fontWeight: 600 }}>Your preview is ready</p>
              <div
                style={{
                  display: "flex",
                  gap: "0.5rem",
                  flexWrap: "wrap",
                  marginTop: "0.75rem",
                }}
              >
                <Button
                  variant="ghost"
                  onClick={() => void player.toggle(resultTrack)}
                >
                  {resultPlaying ? (
                    <>
                      <Pause className="w-4 h-4" aria-hidden /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" aria-hidden /> Play
                    </>
                  )}
                </Button>
                <a
                  className="lr-btn lr-btn-ghost"
                  href={audioUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={audioIsBlob ? "voisss-preview.mp3" : undefined}
                >
                  Open audio
                </a>
              </div>
              <p className="lr-quiet">The call you just made:</p>
              <CodeBlock label="request" code={lastCallSnippet} />
            </div>
          )}
        </section>

        {/* Tier 0/1 — the quickstart. */}
        <section
          style={{ marginTop: "var(--lr-space-xl)" }}
          aria-label="Quickstart"
        >
          <div className="lr-audition-head">
            <h2>Integrate in minutes</h2>
            <span>Any HTTP client works</span>
          </div>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "0.5rem",
              marginBottom: "0.75rem",
            }}
            role="tablist"
            aria-label="Framework"
          >
            {QUICKSTART_SNIPPETS.map((s) => (
              <Chip
                key={s.id}
                role="tab"
                aria-selected={activeTab === s.id}
                onClick={() => setActiveTab(s.id)}
              >
                {s.icon} {s.name}
              </Chip>
            ))}
          </div>
          <CodeBlock label={activeSnippet.name} code={activeSnippet.code} />
        </section>


        {/* Tier 1 — payments, pricing, and ecosystem behind disclosures. */}
        <div style={{ marginTop: "var(--lr-space-xl)" }}>
          <Disclosure
            title="Self-paying agents (payer-signed x402)"
            variant="section"
            name="developers"
            id="agentic-payments"
          >
            <p style={{ marginTop: 0 }}>
              The buyer&apos;s own wallet signs an exact USDC authorization on Base.
              VOISSS verifies that authorization before incurring provider generation
              cost, settles it only after generation/storage succeeds, and returns a
              transaction hash only when settlement succeeds. Verification alone is not
              payment proof. Dynamic server-custody signing and OWS multi-chain payment
              compatibility are retired; generation payments do not themselves split
              revenue to contributors.
            </p>
            <ul className="lr-reasons">
              <li><strong>402 first</strong> — read the payment requirements, sign with the payer wallet, then retry with X-PAYMENT.</li>
              <li><strong>Exact payment</strong> — sender, recipient, amount, scheme, and network must match the requirements.</li>
              <li><strong>Receipt evidence</strong> — successful paid responses include output audio SHA-256, settlement hash, manifest hash, and receipt provenance.</li>
            </ul>
          </Disclosure>

          <Disclosure
            title="Pricing & revenue split"
            variant="section"
            name="developers"
            id="pricing"
          >
            <p style={{ marginTop: 0 }}>
              <strong
                style={{
                  fontFamily: "var(--lr-font-display)",
                  fontSize: "1.5rem",
                  color: "var(--lr-ink)",
                }}
              >
                $0.000001
              </strong>{" "}
              per character — no monthly fees, no minimum commitment.
            </p>
            <p>
              Generation payment is a metered service payment and is separate
              from voice licensing. When a contributor listing is purchased
              through VoiceLicenseMarket.sol, that license purchase splits
              70% contributor / 30% protocol on-chain. Do not treat a per-use
              generation payment as a contributor royalty unless a future
              contract explicitly implements that split.
            </p>
          </Disclosure>

          <Disclosure
            title="Frameworks & agent commerce"
            variant="section"
            name="developers"
            id="frameworks"
          >
            <ul className="lr-reasons">
              <li>
                <strong>Framework agnostic</strong> — any HTTP client:
                LangChain, Vercel AI SDK, Eliza, or raw fetch.
              </li>
              <li>
                <strong>Agent-native payment</strong> — standard x402 v1 exact
                USDC payment on Base, with no bespoke custodial wallet path.
              </li>
              <li>
                <strong>Type-safe clients</strong> — generate from the OpenAPI
                spec (
                <a
                  href="/api/agents/openapi.json"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={linkStyle}
                >
                  /api/agents/openapi.json
                </a>
                ).
              </li>
            </ul>
          </Disclosure>
        </div>

        <div
          style={{
            display: "flex",
            gap: "0.5rem",
            flexWrap: "wrap",
            marginTop: "var(--lr-space-xl)",
          }}
        >
          <Link href="/marketplace" className="lr-btn lr-btn-primary">
            Browse voices
          </Link>
          <Link href="/generate" className="lr-btn lr-btn-ghost">
            Open the workspace
          </Link>
        </div>
      </div>
    </main>
  );
}

