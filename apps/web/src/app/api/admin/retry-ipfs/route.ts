import { NextResponse } from 'next/server';

const RETIRED_BODY = {
  success: false,
  code: 'IPFS_RETRY_QUEUE_RETIRED',
  error: 'The temporary-audio IPFS retry queue is retired',
  reason:
    'Retrying uploads after a response could not update the already-issued audio URL or license receipt, and deleting the temporary object made the fallback less durable rather than more coherent. Paid generation now fails before settlement when durable storage is unavailable instead of pretending a reliable retry pipeline exists.',
  successor: 'Configure Pinata/IPFS before enabling paid generation; generation returns 503 before payment settlement when durable storage is unavailable.',
} as const;

function retired() {
  return NextResponse.json(RETIRED_BODY, { status: 410 });
}

export async function POST() {
  return retired();
}

export async function GET() {
  return retired();
}

export const dynamic = 'force-dynamic';
