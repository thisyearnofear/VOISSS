import { NextResponse } from "next/server";

/**
 * ElevenLabs voice import is retired until provider terms, contributor consent,
 * and the pending-publish pipeline are verifiable end-to-end. The previous flow
 * could persist a pending listing without proving sublicensing rights or ever
 * completing publication.
 */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: "ElevenLabs voice import is retired",
      successor: "/sell",
      reason:
        "Record original contributor audio or attach explicit machine-readable rights terms before listing. Imported provider voices cannot be treated as licensable contributor inventory by API-key possession alone.",
    },
    { status: 410 },
  );
}
