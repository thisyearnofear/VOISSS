import { NextRequest, NextResponse } from 'next/server';
import { getMarketplaceCatalog } from '@/lib/marketplace-indexer';
import {
  buildVoiceLicenseManifestBundle,
  unresolvedProviderVoiceContext,
  voiceContextFromMarketplaceVoice,
} from '@/lib/voice-license';

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const { searchParams, origin } = new URL(req.url);
    const voiceId = searchParams.get('voiceId')?.trim();

    if (!voiceId) {
      return NextResponse.json({
        success: false,
        error: 'voiceId query parameter is required',
      }, { status: 400 });
    }

    let voices: Awaited<ReturnType<typeof getMarketplaceCatalog>> = [];
    let resolutionWarning: string | undefined;
    try {
      voices = await getMarketplaceCatalog({}, origin);
    } catch (catalogError) {
      resolutionWarning = 'Catalog resolution unavailable; returned an unverified fallback manifest.';
      console.warn('[licenses/manifest] catalog resolution failed; returning unverified fallback:', catalogError);
    }
    const voice = voices.find(
      (candidate) => candidate.id === voiceId || candidate.contractVoiceId === voiceId
    );
    const context = voice
      ? voiceContextFromMarketplaceVoice(voice)
      : unresolvedProviderVoiceContext(voiceId);
    const manifestUri = `${origin}/api/licenses/manifest?voiceId=${encodeURIComponent(voiceId)}`;
    const { manifest, manifestHash } = await buildVoiceLicenseManifestBundle(context, { manifestUri });

    return NextResponse.json({
      success: true,
      data: {
        resolved: Boolean(voice),
        ...(resolutionWarning && { resolutionWarning }),
        manifestHash,
        manifest,
      },
    }, {
      headers: {
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (error) {
    console.error('License manifest error:', error);
    return NextResponse.json({
      success: false,
      error: 'Failed to build license manifest',
    }, { status: 500 });
  }
}

export const dynamic = 'force-dynamic';
