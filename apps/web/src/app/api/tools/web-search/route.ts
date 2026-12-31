import { NextResponse } from "next/server";

const retirement = {
  success: false,
  error: "The ElevenLabs web-search tool is retired",
  reason:
    "Firecrawl-backed conversational scraping is outside the focused voice license-evidence product.",
};

export async function GET() {
  return NextResponse.json(retirement, { status: 410 });
}

export async function POST() {
  return NextResponse.json(retirement, { status: 410 });
}
