import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { rateLimiters, getIdentifier, getRateLimitHeaders } from '@/lib/rate-limit';

export const runtime = 'nodejs';

const DEFAULT_IPFS_GATEWAY = 'https://gateway.pinata.cloud/ipfs/';
const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

function safeFilename(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 120) || `voisss-recording-${Date.now()}.webm`;
}

/**
 * POST /api/ipfs/upload
 *
 * Authenticated contributor-audio pinning. Pinata credentials must remain
 * server-only; browser clients upload the audio here rather than using a
 * NEXT_PUBLIC credential embedded in the JavaScript bundle.
 */
export async function POST(req: NextRequest) {
  try {
    const user = requireAuth(req);

    const identifier = `${user.address.toLowerCase()}:${getIdentifier(req)}`;
    const rateLimitResult = await rateLimiters.voiceGeneration.check(identifier);
    if (!rateLimitResult.success) {
      return NextResponse.json(
        { success: false, error: 'Rate limit exceeded. Please try again later.' },
        { status: 429, headers: getRateLimitHeaders(rateLimitResult) }
      );
    }

    const contentType = req.headers.get('content-type') || '';
    if (!contentType.includes('multipart/form-data')) {
      return NextResponse.json(
        { success: false, error: 'Expected multipart/form-data' },
        { status: 400 }
      );
    }

    const form = await req.formData();
    const audio = form.get('audio');
    if (!(audio instanceof Blob)) {
      return NextResponse.json(
        { success: false, error: 'Missing audio file' },
        { status: 400 }
      );
    }

    if (audio.size <= 0) {
      return NextResponse.json(
        { success: false, error: 'Audio file is empty' },
        { status: 400 }
      );
    }
    if (audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { success: false, error: 'Audio file exceeds the 15 MB contributor recording limit' },
        { status: 413 }
      );
    }
    if (audio.type && !audio.type.startsWith('audio/')) {
      return NextResponse.json(
        { success: false, error: 'Only audio uploads are supported' },
        { status: 400 }
      );
    }

    const apiKey = process.env.PINATA_API_KEY;
    const apiSecret = process.env.PINATA_API_SECRET;
    if (!apiKey || !apiSecret) {
      return NextResponse.json(
        { success: false, error: 'IPFS persistence is not configured' },
        { status: 501 }
      );
    }

    const declaredName = String(form.get('filename') || '');
    const fileName = safeFilename(
      declaredName ||
        ('name' in audio && typeof audio.name === 'string' ? audio.name : '')
    );
    const durationRaw = Number(form.get('duration') || 0);
    const durationSeconds = Number.isFinite(durationRaw)
      ? Math.max(0, Math.min(600, durationRaw))
      : 0;
    const gateway = process.env.NEXT_PUBLIC_IPFS_GATEWAY_URL || DEFAULT_IPFS_GATEWAY;

    const pinataForm = new FormData();
    pinataForm.append('file', audio, fileName);
    pinataForm.append(
      'pinataMetadata',
      JSON.stringify({
        name: `voisss-contributor-recording-${fileName}`,
        keyvalues: {
          purpose: 'contributor-recording',
          contributor: user.address,
          source: 'voisss-studio',
          mimeType: audio.type || 'application/octet-stream',
          sizeBytes: audio.size.toString(),
          durationSeconds: durationSeconds.toString(),
          archivedAt: new Date().toISOString(),
        },
      })
    );

    const response = await fetch('https://api.pinata.cloud/pinning/pinFileToIPFS', {
      method: 'POST',
      headers: {
        pinata_api_key: apiKey,
        pinata_secret_api_key: apiSecret,
      },
      body: pinataForm,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      console.error('Pinata contributor recording upload failed:', response.status, detail.slice(0, 300));
      return NextResponse.json(
        { success: false, error: 'IPFS upload failed' },
        { status: 502 }
      );
    }

    const result = await response.json();
    const hash = String(result.IpfsHash || '');
    if (!hash) {
      return NextResponse.json(
        { success: false, error: 'IPFS upload did not return a content hash' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        hash,
        size: typeof result.PinSize === 'number' ? result.PinSize : audio.size,
        url: `${gateway}${hash}`,
      },
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'No authentication token' || error.message === 'Invalid or expired session')
    ) {
      return NextResponse.json(
        { success: false, error: 'Please sign in before saving contributor audio' },
        { status: 401 }
      );
    }

    console.error('IPFS upload route failed:', error);
    return NextResponse.json(
      { success: false, error: 'IPFS upload failed' },
      { status: 500 }
    );
  }
}
