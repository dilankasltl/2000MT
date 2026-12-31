import { NextResponse } from 'next/server';
import { getTrackerState } from '@/lib/trackerStore';
import { buildWorkbookBuffer } from '@/lib/excelParser';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const state = await getTrackerState();
    const buf = buildWorkbookBuffer(state);
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="SUN-TWS-MISSION-2000-MT.xlsx"',
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to export workbook' },
      { status: 500 }
    );
  }
}
