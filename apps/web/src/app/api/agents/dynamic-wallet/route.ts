import { NextResponse } from 'next/server';

const RETIRED_BODY = {
  success: false,
  code: 'DYNAMIC_SERVER_WALLET_RETIRED',
  error: 'Dynamic server-wallet payment compatibility is retired',
  reason:
    'Server-custody signing could spend a provisioned wallet for any caller who supplied the associated agent address. The focused product uses payer-signed x402 exact USDC payment instead of server-custody payment authority.',
  successors: ['/api/agents/vocalize/quote', '/api/agents/vocalize'],
} as const;

function retired() {
  return NextResponse.json(RETIRED_BODY, { status: 410 });
}

export async function GET() {
  return retired();
}

export async function POST() {
  return retired();
}
