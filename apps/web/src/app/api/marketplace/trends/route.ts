import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      success: false,
      error: "Marketplace trends are retired",
      reason:
        "This experimental scraping surface is outside the focused voice licensing product and was not part of the canonical discovery or license-evidence flow.",
    },
    { status: 410 },
  );
}
