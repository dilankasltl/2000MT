import { NextResponse } from 'next/server';
import { computeMetrics, getTrackerState, saveTrackerState } from '@/lib/trackerStore';
import { getWhatsAppState, sendMilestoneWhatsApp } from '@/lib/whatsapp';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const whatsapp = await getWhatsAppState();
    return NextResponse.json({ success: true, ...whatsapp });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to check WhatsApp status' },
      { status: 500 }
    );
  }
}

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const state = await getTrackerState();
    const metrics = computeMetrics(state);
    const targetPhone = (body.phone || state.vinodPhone || '').trim();

    if (!targetPhone) {
      return NextResponse.json({ success: false, error: 'Target phone number is required.' }, { status: 400 });
    }

    const previewMt = body.previewMt !== undefined ? Number(body.previewMt) : metrics.cumulativeMt;
    const result = await sendMilestoneWhatsApp({
      cumulativeMt: Number.isFinite(previewMt) ? previewMt : metrics.cumulativeMt,
      targetMt: metrics.targetMt,
      achievedTime: metrics.latestFilledTime,
      toPhone: targetPhone,
      subtitle: state.subtitle,
    });

    const isDefaultVinod =
      targetPhone.replace(/\D/g, '') === String(state.vinodPhone).replace(/\D/g, '');

    const now = new Date().toISOString();
    const nextLogs = [
      ...(state.logs || []),
      {
        at: now,
        type: 'whatsapp',
        message: `Manual WhatsApp banner (${Number(previewMt).toFixed(2)} MT) sent to ${result.recipient} via ${result.method}.`,
      },
    ];

    const updated = await saveTrackerState({
      ...state,
      milestoneAlertSent: body.markSent && isDefaultVinod ? true : state.milestoneAlertSent,
      milestoneAlertSentAt: body.markSent && isDefaultVinod ? now : state.milestoneAlertSentAt,
      milestoneAlertValue: body.markSent && isDefaultVinod ? metrics.cumulativeMt : state.milestoneAlertValue,
      milestoneMessageId: body.markSent && isDefaultVinod ? (result.idMessage || null) : state.milestoneMessageId,
      logs: nextLogs,
    });

    return NextResponse.json({
      success: true,
      result,
      state: updated,
      metrics: computeMetrics(updated),
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to send WhatsApp message' },
      { status: 500 }
    );
  }
}
