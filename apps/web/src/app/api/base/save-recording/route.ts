import { NextResponse } from 'next/server';

const retired = {
  success: false,
  error: 'Gasless recording saves are retired',
  successor: 'wallet-signed VoiceRecords save from /sell',
  reason:
    'The spender-server flow could not keep contributor provenance ownership and marketplace license control aligned. Contributor saves now use the persistent connected wallet for both recording provenance and optional license listing.',
};

export async function POST() {
  return NextResponse.json(retired, { status: 410 });
}

export async function GET() {
  return NextResponse.json(retired, { status: 410 });
}
