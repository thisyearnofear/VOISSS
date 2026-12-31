import { NextRequest, NextResponse } from "next/server";
import { getMarketplaceCatalog } from "@/lib/marketplace-indexer";

const VALID_LICENSE_TYPES = ["exclusive", "non-exclusive"] as const;

/**
 * GET /api/marketplace/voices
 *
 * Browse available voice listings.
 * Query params: language, tone, minPrice, maxPrice, licenseType, contributor, limit
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(req.url);

    const language = searchParams.get("language");
    const tone = searchParams.get("tone");
    const minPrice = searchParams.get("minPrice");
    const maxPrice = searchParams.get("maxPrice");
    const contributor = searchParams.get("contributor");
    const rawLicenseType = searchParams.get("licenseType");
    const rawLimit = searchParams.get("limit");

    // Validate licenseType if provided
    const licenseType = rawLicenseType
      ? VALID_LICENSE_TYPES.includes(rawLicenseType as typeof VALID_LICENSE_TYPES[number])
        ? (rawLicenseType as typeof VALID_LICENSE_TYPES[number])
        : null
      : null;

    if (rawLicenseType && !licenseType) {
      return NextResponse.json({
        success: false,
        error: `Invalid licenseType. Must be one of: ${VALID_LICENSE_TYPES.join(', ')}`
      }, { status: 400 });
    }

    for (const [name, value] of [["minPrice", minPrice], ["maxPrice", maxPrice]] as const) {
      if (value && !/^\d+$/.test(value)) {
        return NextResponse.json({
          success: false,
          error: `Invalid ${name}. Must be an integer atomic USDC amount.`
        }, { status: 400 });
      }
    }

    let limit: number | null = null;
    if (rawLimit !== null) {
      if (!/^\d+$/.test(rawLimit)) {
        return NextResponse.json({
          success: false,
          error: 'Invalid limit. Must be an integer between 1 and 500.'
        }, { status: 400 });
      }
      limit = Number.parseInt(rawLimit, 10);
      if (limit < 1 || limit > 500) {
        return NextResponse.json({
          success: false,
          error: 'Invalid limit. Must be an integer between 1 and 500.'
        }, { status: 400 });
      }
    }

    // Merged catalog: on-chain licensed listings + platform (ElevenLabs)
    // voices. Origin is passed so the catalog fetch can use the same-origin
    // /api/voices proxy where one is configured.
    // nginx proxies with Host set to the workers.dev origin and the
    // public host in X-Forwarded-Host — prefer it for public URLs.
    const forwardedHost = req.headers.get('x-forwarded-host');
    const origin = forwardedHost ? `https://${forwardedHost}` : new URL(req.url).origin;
    const voices = await getMarketplaceCatalog(
      {
        language,
        tone,
        minPrice,
        maxPrice,
        contributor,
        licenseType,
      },
      origin
    );
    const limitedVoices = limit === null ? voices : voices.slice(0, limit);
    const voicesWithLicenseManifests = limitedVoices.map((voice) => ({
      ...voice,
      licenseManifestUrl: `${origin}/api/licenses/manifest?voiceId=${encodeURIComponent(voice.contractVoiceId)}`,
    }));

    return NextResponse.json({
      success: true,
      data: {
        voices: voicesWithLicenseManifests,
        total: voices.length,
        count: voicesWithLicenseManifests.length,
      },
    });
  } catch (error) {
    console.error("Marketplace browse error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to fetch voice listings",
      },
      { status: 500 }
    );
  }
}

export const dynamic = "force-dynamic";
