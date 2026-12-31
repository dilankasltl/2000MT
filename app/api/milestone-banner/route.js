import { NextResponse } from 'next/server';
import { generateMilestoneBannerBuffer } from '@/lib/bannerGenerator';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const mt = Number(searchParams.get('mt') || '2000.20');
    const target = Number(searchParams.get('target') || '2000');
    const subtitle = searchParams.get('subtitle') || 'Four Plants. One Team. One Historic Milestone.';

    const buf = await generateMilestoneBannerBuffer({
      cumulativeMt: Number.isFinite(mt) ? mt : 2000.2,
      targetMt: Number.isFinite(target) && target > 0 ? target : 2000,
      subtitle,
    });

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to render banner' },
      { status: 500 }
    );
  }
}
