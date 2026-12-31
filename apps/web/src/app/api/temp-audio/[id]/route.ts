import { NextResponse } from 'next/server';

/**
 * Retired. Temporary process-local audio URLs were never durable provenance
 * storage, especially in serverless deployments. Paid generation now fails
 * before x402 settlement when durable IPFS storage is unavailable rather than
 * charging for an ephemeral fallback object.
 */
export async function GET() {
  return NextResponse.json(
    {
      success: false,
      code: 'TEMP_AUDIO_RETIRED',
      error: 'Temporary audio storage is retired',
      reason:
        'Process-local audio fallback was not durable provenance storage. Paid generation now withholds output and does not settle payment when durable IPFS storage fails.',
    },
    { status: 410, headers: { 'Cache-Control': 'no-store' } }
  );
}

export const dynamic = 'force-dynamic';
