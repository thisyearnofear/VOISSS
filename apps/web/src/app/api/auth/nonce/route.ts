import { NextResponse } from 'next/server';
import { generateNonce } from '@/lib/auth';

/**
 * Generate a nonce for wallet signing
 * POST /api/auth/nonce
 */
export async function POST() {
  try {
    // Return a short-lived server-sealed nonce. Verification must not accept
    // arbitrary caller-chosen nonce strings, because that would make captured
    // signatures replayable.
    const nonce = generateNonce();

    return NextResponse.json({ nonce });
  } catch (error) {
    console.error('Nonce generation failed:', error);
    return NextResponse.json(
      { error: 'Failed to generate nonce' },
      { status: 500 }
    );
  }
}
