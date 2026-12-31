import { NextResponse } from "next/server";

function retired() {
  return NextResponse.json(
    {
      success: false,
      error: "Manual mission reward distribution is retired",
      reason:
        "The previous endpoint only wrote a process-local pending record and did not transfer tokens. VOISSS no longer operates mission rewards; do not treat these records as payable balances.",
    },
    { status: 410 },
  );
}

export async function GET() {
  return retired();
}

export async function POST() {
  return retired();
}
