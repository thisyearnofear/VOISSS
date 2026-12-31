import { NextResponse } from "next/server";

const retirement = {
  success: false,
  error: "The ElevenLabs blockchain-stats tool is retired",
  replacement:
    "Inspect VoiceRecords and VoiceLicenseMarket directly on Base or use the focused license-evidence APIs.",
};

export async function GET() {
  return NextResponse.json(retirement, { status: 410 });
}

export async function HEAD() {
  return new NextResponse(null, { status: 410 });
}
