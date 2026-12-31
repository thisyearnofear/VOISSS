import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const body = {
  success: false,
  code: 'AGENT_VOICE_CLONE_RETIRED',
  error: 'Agent voice cloning is retired',
  reason:
    'Voice cloning is a consent-bound contributor studio operation, not an anonymous autonomous-agent capability. Signed-in contributors may use the studio clone workflow; it is not part of the public agent API.',
};

export async function GET() {
  return NextResponse.json(body, { status: 410 });
}

export async function POST() {
  return NextResponse.json(body, { status: 410 });
}
