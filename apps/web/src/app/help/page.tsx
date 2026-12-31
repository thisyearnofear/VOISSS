import Link from "next/link";
import { MessageCircle } from "lucide-react";

const QA = [
  {
    title: "Find a voice",
    body: "Open Discover, describe the sound in plain English, listen to ranked matches, and inspect the stated source before choosing one.",
    cta: "Open Discover",
    href: "/marketplace",
  },
  {
    title: "Preview before paying",
    body: "Browser previews are free, capped at three per browser and 500 characters. Previews are ephemeral audio streams; paid generation returns durable output and license evidence.",
    cta: "Open Workspace",
    href: "/generate",
  },
  {
    title: "Understand the rights",
    body: "Every voice has a machine-readable manifest. Provider catalog voices are labeled as provider terms; contributor listings are labeled as claimed unless explicit license terms are attached. Do not treat playback or generation access as a blanket commercial license.",
    cta: "Inspect a manifest",
    href: "/api/licenses/manifest?voiceId=21m00Tcm4TlvDq8ikWAM",
  },
  {
    title: "Generate through the API",
    body: "POST /api/agents/vocalize with text, voiceId, and agentAddress. Paid responses include audio plus a generation receipt binding the audio hash, payment evidence, model, and rights snapshot.",
    cta: "Developer quickstart",
    href: "/developers",
  },
  {
    title: "License contributor inventory",
    body: "Contributor listings can be purchased through VoiceLicenseMarket on Base. That license purchase splits 70% to the contributor and 30% to the protocol at purchase time. Per-use generation payment is separate and is not automatically a contributor royalty.",
    cta: "Browse listings",
    href: "/marketplace",
  },
  {
    title: "Contribute a voice",
    body: "Record original audio or audio you are authorized to license, prepare metadata in the Studio, and publish an on-chain listing. ElevenLabs import is paused until consent and sublicensing rights can be verified end-to-end.",
    cta: "Contributor flow",
    href: "/sell",
  },
];

export default function HelpPage() {
  return (
    <main id="listening-main">
      <div className="lr-wrap" style={{ paddingBottom: "var(--lr-space-2xl)" }}>
        <div className="text-center mb-8" style={{ paddingTop: "var(--lr-space-md)" }}>
          <h1 className="lr-h1" style={{ fontSize: "clamp(2rem, 4vw, 3rem)" }}>Help</h1>
          <p className="lr-lede">The focused flow: discover, preview, inspect rights, generate, or contribute.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-w-4xl mx-auto mb-10">
          {QA.map((item) => (
            <article key={item.title} className="lr-card">
              <h2 className="text-base font-semibold text-white" style={{ margin: "0 0 0.5rem" }}>{item.title}</h2>
              <p className="text-sm text-gray-300" style={{ margin: "0 0 0.75rem" }}>{item.body}</p>
              <Link href={item.href} className="inline-flex items-center gap-1.5 text-sm font-medium" style={{ color: "var(--lr-accent)" }}>
                {item.cta} <span aria-hidden>→</span>
              </Link>
            </article>
          ))}
        </div>
        <div className="lr-card max-w-3xl mx-auto mb-10">
          <div className="flex items-center gap-2 mb-2 justify-center">
            <MessageCircle className="w-5 h-5" aria-hidden style={{ color: "var(--lr-accent)" }} />
            <h2 className="text-xl font-bold text-white" style={{ margin: 0 }}>Try the main loop</h2>
          </div>
          <p className="text-gray-300 text-sm text-center mb-4">Start with a real voice and a real script, then inspect the license evidence before integrating.</p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link href="/marketplace" className="lr-btn text-center">Discover voices</Link>
            <Link href="/generate" className="lr-btn lr-btn-ghost text-center">Open Workspace</Link>
            <Link href="/developers" className="lr-btn lr-btn-ghost text-center">API docs</Link>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-4xl mx-auto">
          <a href="mailto:support@voisss.famile.xyz" className="lr-card text-center">
            <h3 className="font-semibold text-white mb-1">Email</h3>
            <p className="text-gray-400 text-sm" style={{ margin: 0 }}>support@voisss.famile.xyz</p>
          </a>
          <a href="https://discord.gg/voisss" target="_blank" rel="noopener noreferrer" className="lr-card text-center">
            <h3 className="font-semibold text-white mb-1">Discord</h3>
            <p className="text-gray-400 text-sm" style={{ margin: 0 }}>Community help</p>
          </a>
          <a href="https://twitter.com/voisss_app" target="_blank" rel="noopener noreferrer" className="lr-card text-center">
            <h3 className="font-semibold text-white mb-1">X</h3>
            <p className="text-gray-400 text-sm" style={{ margin: 0 }}>Updates &amp; support</p>
          </a>
        </div>
      </div>
    </main>
  );
}
