import { NextRequest, NextResponse } from 'next/server';
import { getIdentifier, getRateLimitHeaders, rateLimiters } from '@/lib/rate-limit';

function bounded(value: unknown, max = 1000): unknown {
  if (typeof value === 'string') return value.slice(0, max);
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => bounded(item, 300));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .slice(0, 30)
        .map(([key, item]) => [key.slice(0, 80), bounded(item, 300)]),
    );
  }
  return value;
}

export async function POST(request: NextRequest) {
  const identifier = getIdentifier(request);
  const rateLimitCheck = await rateLimiters.standard.check(identifier);
  if (!rateLimitCheck.success) {
    return NextResponse.json(
      { message: 'Rate limit exceeded' },
      { status: 429, headers: getRateLimitHeaders(rateLimitCheck) },
    );
  }

  try {
    const errorData = bounded(await request.json());
    const errorReport = {
      type: 'client_error_report',
      report: errorData,
      serverTimestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV,
      version: process.env.npm_package_version || 'unknown',
    };

    // Cloudflare/Node logs are the current observability sink. Keep the report
    // bounded so this endpoint cannot be used as an unbounded log-injection or
    // storage amplification channel.
    console.error(JSON.stringify(errorReport));

    return NextResponse.json(
      { message: 'Error reported successfully' },
      { status: 200 }
    );
  } catch (error) {
    console.error('Failed to process error report:', error);
    return NextResponse.json(
      { message: 'Failed to process error report' },
      { status: 500 }
    );
  }
}
