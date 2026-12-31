import { NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * Transcript share links are retired until transcripts are durably persisted.
 * The previous endpoint minted /studio URLs even though /studio did not exist
 * and the transcript was never stored, so every shared link dead-ended.
 */
export async function POST() {
  return NextResponse.json(
    {
      ok: false,
      error: "Transcript share links are retired",
      reason:
        "Sharing requires durable transcript persistence and a real read-only transcript route. Use the transcript export flow instead.",
    },
    { status: 410 },
  );
}
