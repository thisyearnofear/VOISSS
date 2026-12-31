import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getContributorProviderVoices, getPlatformVoices } from '@/lib/marketplace-indexer';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const user = requireAuth(req);
    const [platformVoices, ownedVoices] = await Promise.all([
      getPlatformVoices(req.nextUrl.origin),
      getContributorProviderVoices(user.address, req.nextUrl.origin),
    ]);
    const voices = [
      ...platformVoices.map((voice) => ({
        voiceId: voice.contractVoiceId,
        name: voice.metadata?.title || voice.contractVoiceId,
        description: voice.trust?.details,
        access: 'provider-catalog',
      })),
      ...ownedVoices.map((voice) => ({
        voiceId: voice.voiceId,
        name: voice.name || voice.voiceId,
        description: 'Contributor-owned provider clone evidence. Available only for your authenticated transformation workflow; not public marketplace inventory.',
        access: 'owner-only-contributor-clone',
      })),
    ];
    return new Response(JSON.stringify({ voices }), { status: 200, headers: { 'content-type': 'application/json' } });
  } catch (err: any) {
    if (err?.message === 'No authentication token' || err?.message === 'Invalid or expired session') {
      return new Response(JSON.stringify({ error: 'Please sign in to browse transformation voices' }), { status: 401 });
    }
    console.error('list-voices error', err);
    return new Response(JSON.stringify({ error: err?.message || 'Internal error' }), { status: 500 });
  }
}
