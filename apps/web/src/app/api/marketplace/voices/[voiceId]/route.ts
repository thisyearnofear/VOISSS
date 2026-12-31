import { NextRequest, NextResponse } from 'next/server';
import { getMarketplaceCatalog } from '@/lib/marketplace-indexer';

/**
 * GET /api/marketplace/voices/[voiceId]
 *
 * Fetch a single voice by its listing ID.
 * Used by the SSR detail page to hydrate with full data.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ voiceId: string }> }
): Promise<NextResponse> {
  try {
    const { voiceId } = await params;

    const allVoices = await getMarketplaceCatalog(
      {},
      new URL(request.url).origin
    );
    const voice = allVoices.find(
      (v) => v.id === voiceId || v.contractVoiceId === voiceId
    ) as typeof allVoices[number] | undefined;

    if (!voice) {
      return NextResponse.json(
        { success: false, error: 'Voice not found' },
        { status: 404 }
      );
    }

    const forwardedHost = request.headers.get('x-forwarded-host');
    const origin = forwardedHost ? `https://${forwardedHost}` : new URL(request.url).origin;
    return NextResponse.json({
      success: true,
      data: {
        voice: {
          ...voice,
          licenseManifestUrl: `${origin}/api/licenses/manifest?voiceId=${encodeURIComponent(voice.contractVoiceId)}`,
        },
      },
    });
  } catch (error) {
    console.error('Voice detail API error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch voice details' },
      { status: 500 }
    );
  }
}

export const dynamic = 'force-dynamic';
