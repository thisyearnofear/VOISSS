import { NextResponse } from 'next/server';

const RETIRED_BODY = {
  success: false,
  code: 'AGENT_EVENTS_RETIRED',
  error: 'Agent event subscriptions are retired',
  reason:
    'The focused VOISSS API is synchronous generation plus retrievable license receipts. The speculative central event hub was not part of the supported public API and is unsuitable for serverless deployment.',
  successors: [
    '/api/agents/vocalize',
    '/api/licenses/receipts',
  ],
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

export async function DELETE() {
  return retired();
}
