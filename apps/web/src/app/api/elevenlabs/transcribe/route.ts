import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: "ElevenLabs transcription alias is retired",
      successor: "/api/transcript/transcribe",
      reason:
        "Use the canonical transcript endpoint. Keeping duplicate provider-specific transcription surfaces split the workspace flow.",
    },
    { status: 410 },
  );
}
