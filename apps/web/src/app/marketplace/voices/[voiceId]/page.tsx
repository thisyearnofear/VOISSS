import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { MarketplaceVoice } from "@/lib/marketplace-indexer";
import { getPageMetadata } from "@/lib/page-metadata";
import {
  DEMO_VOICES,
  formatLicensePriceUsdc,
  voiceDisplayName,
} from "@/lib/voice-detail";
import { VoiceListeningRoom } from "@/components/listening/VoiceListeningRoom";

interface VoiceDetailPageProps {
  params: Promise<{ voiceId: string }>;
}

async function fetchVoice(voiceId: string): Promise<MarketplaceVoice | null> {
  const baseUrl =
    process.env.NEXT_PUBLIC_BASE_URL || "https://voisss.famile.xyz";
  try {
    const res = await fetch(`${baseUrl}/api/marketplace/voices?limit=500`, {
      next: { revalidate: 300 }, // 5 min cache
    });
    if (!res.ok) return null;
    const data = await res.json();
    const voices: MarketplaceVoice[] = Array.isArray(data?.data?.voices)
      ? data.data.voices
      : [];
    return (
      voices.find((v) => v.id === voiceId || v.contractVoiceId === voiceId) ||
      null
    );
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: VoiceDetailPageProps): Promise<Metadata> {
  const { voiceId } = await params;
  const voice = (await fetchVoice(voiceId)) || DEMO_VOICES[voiceId] || null;
  const name = voice ? voiceDisplayName(voice) : "Voice";
  const language = voice?.voiceProfile?.language || "English";
  const title = `${name} Voice — License evidence and generation | VOISSS`;
  const description = voice?.source === "platform"
    ? `Preview the ${name} voice (${language}), inspect provider-rights metadata, and generate through the metered VOISSS API.`
    : `Inspect the ${name} voice listing (${language}), machine-readable rights evidence, contributor provenance, and on-chain license purchase path on Base.`;

  return {
    title,
    description,
    ...getPageMetadata("/marketplace"),
    alternates: {
      canonical: `/marketplace/voices/${voiceId}`,
    },
    openGraph: {
      title,
      description,
      url: `/marketplace/voices/${voiceId}`,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/og-image.png"],
    },
  };
}

export default async function VoiceDetailPage({ params }: VoiceDetailPageProps) {
  const { voiceId } = await params;
  const voice = await fetchVoice(voiceId);
  const displayVoice = voice || DEMO_VOICES[voiceId];

  if (!displayVoice) {
    notFound();
  }

  const name = voiceDisplayName(displayVoice);
  const language = displayVoice.voiceProfile?.language || "English";
  const accent = displayVoice.voiceProfile?.accent || "Neutral";

  // Structured data for SEO. Do not invent ratings or imply that provider
  // catalog voices are contributor-licensed inventory.
  const structuredData: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${name} voice`,
    description:
      displayVoice.source === "platform"
        ? `${name} provider catalog voice (${language}, ${accent}) with metered generation and machine-readable license evidence.`
        : `${name} contributor voice listing (${language}, ${accent}) with on-chain provenance and machine-readable license evidence.`,
    brand: { "@type": "Brand", name: "VOISSS" },
    additionalProperty: [
      { "@type": "PropertyValue", name: "Language", value: language },
      { "@type": "PropertyValue", name: "Accent", value: accent },
      {
        "@type": "PropertyValue",
        name: "Rights basis",
        value: displayVoice.source === "platform" ? "provider terms" : `${displayVoice.licenseType} contributor license`,
      },
    ],
  };

  let priceAtomic = 0n;
  try {
    priceAtomic = BigInt(displayVoice.price || "0");
  } catch {
    priceAtomic = 0n;
  }

  if (displayVoice.source !== "platform" && priceAtomic > 0n) {
    structuredData.offers = {
      "@type": "Offer",
      price: formatLicensePriceUsdc(displayVoice.price),
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: `/marketplace/voices/${voiceId}`,
      seller: {
        "@type": "Organization",
        name: "Voice contributor",
        identifier: displayVoice.contributorAddress,
      },
    };
  }

  // A trust/provenance score is not a user review rating. Do not emit
  // schema.org aggregateRating unless real review evidence exists.

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <VoiceListeningRoom voice={displayVoice} />
    </>
  );
}
