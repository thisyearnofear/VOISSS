import { NextRequest, NextResponse } from 'next/server';
import { runJsonPrompt } from '@/lib/ai-inference';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

function isAuthorized(req: NextRequest): boolean {
  const expected = process.env.ADMIN_API_KEY;
  return !!expected && req.headers.get('authorization') === `Bearer ${expected}`;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });
  }

  try {
    const result = await runJsonPrompt(
      "You are a test assistant. Return a JSON object with the key 'status' set to 'active' and 'provider' set to the name of the service you are running on.",
      z.object({ status: z.string(), provider: z.string() })
    );

    return NextResponse.json({
      success: true,
      data: result,
      env: {
        VENICE: !!process.env.VENICE_API_KEY,
        KILOCODE: !!process.env.KILOCODE_API_KEY,
        GEMINI: !!process.env.GEMINI_API_KEY,
      }
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'AI diagnostic failed',
      ...(process.env.NODE_ENV === 'development' && error instanceof Error && { stack: error.stack }),
      env: {
        VENICE: !!process.env.VENICE_API_KEY,
        KILOCODE: !!process.env.KILOCODE_API_KEY,
        GEMINI: !!process.env.GEMINI_API_KEY,
      }
    }, { status: 500 });
  }
}
