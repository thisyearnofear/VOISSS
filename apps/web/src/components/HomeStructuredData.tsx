const siteUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://voisss.famile.xyz";

const structuredData = [
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "VOISSS",
    url: siteUrl,
    logo: `${siteUrl}/logo.png`,
    description: "Voice licensing marketplace for AI agents and applications.",
  },
  {
    "@context": "https://schema.org",
    "@type": "Service",
    name: "VOISSS voice licensing",
    provider: { "@type": "Organization", name: "VOISSS", url: siteUrl },
    serviceType: "Voice licensing for AI agents",
    areaServed: "Worldwide",
    url: `${siteUrl}/marketplace`,
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: "How does voice licensing work?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "A contributor license purchase executes VoiceLicenseMarket on Base and creates verifiable marketplace state. VOISSS also publishes machine-readable manifests and generation receipts so buyers can inspect rights status, payment evidence, audio hashes, and limitations. These artifacts do not by themselves prove a blanket commercial license.",
        },
      },
      {
        "@type": "Question",
        name: "Is the voice recording secure?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Voice artifacts can carry provenance and receipt evidence, but blockchain state is not proof of legal ownership or consent by itself. VOISSS labels provider terms, claimed contributor rights, and unverified inventory distinctly so buyers can review the confidence level.",
        },
      },
      {
        "@type": "Question",
        name: "What are x402 payments?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "x402 is a payment protocol for AI agents that supports automated USDC payment for metered generation. Payment evidence is embedded in the generation receipt.",
        },
      },
      {
        "@type": "Question",
        name: "How much can I earn as a contributor?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "When a contributor license is purchased through VoiceLicenseMarket, the contributor receives 70% of that license purchase and the protocol receives 30%. Per-use generation payment is separate and is not automatically a contributor royalty.",
        },
      },
    ],
  },
];

export default function HomeStructuredData() {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
    />
  );
}
