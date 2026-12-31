import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getLicenseReceipt, listLicenseReceipts } from '@/lib/license-store';

const ReceiptQuerySchema = z.object({
  receiptId: z.string().trim().min(1).max(180).optional(),
  licenseeAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional(),
  voiceId: z.string().trim().min(1).max(160).optional(),
  paymentNonce: z.string().trim().min(1).max(160).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(req.url);
    const parsed = ReceiptQuerySchema.safeParse({
      receiptId: searchParams.get('receiptId') || undefined,
      licenseeAddress: searchParams.get('licenseeAddress') || undefined,
      voiceId: searchParams.get('voiceId') || undefined,
      paymentNonce: searchParams.get('paymentNonce') || undefined,
      limit: searchParams.get('limit') || undefined,
    });

    if (!parsed.success) {
      return NextResponse.json({
        success: false,
        error: `Invalid query: ${parsed.error.issues.map((issue) => issue.message).join(', ')}`,
      }, { status: 400 });
    }

    const { receiptId, licenseeAddress, voiceId, paymentNonce, limit } = parsed.data;

    if (receiptId) {
      const receipt = await getLicenseReceipt(receiptId);
      if (!receipt) {
        return NextResponse.json({
          success: false,
          error: 'License receipt not found',
        }, { status: 404 });
      }

      return NextResponse.json({
        success: true,
        data: { receipt },
      }, {
        headers: {
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }

    if (!licenseeAddress && !voiceId && !paymentNonce) {
      return NextResponse.json({
        success: false,
        error: 'Provide receiptId, paymentNonce, licenseeAddress, or voiceId',
      }, { status: 400 });
    }

    const receipts = await listLicenseReceipts({
      licenseeAddress,
      voiceId,
      paymentNonce,
      limit,
    });

    return NextResponse.json({
      success: true,
      data: {
        receipts,
        total: receipts.length,
      },
    }, {
      headers: {
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (error) {
    console.error('License receipts error:', error);
    return NextResponse.json({
      success: false,
      error: 'Failed to retrieve license receipts',
    }, { status: 500 });
  }
}

export const dynamic = 'force-dynamic';
