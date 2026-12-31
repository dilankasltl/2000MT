import { NextResponse } from 'next/server';
import {
  computeMetrics,
  createDefaultState,
  getTrackerState,
  round2,
  saveTrackerState,
} from '@/lib/trackerStore';
import { applyTrackerUpdateAndCheckMilestone } from '@/lib/milestoneController';
import { getWhatsAppState } from '@/lib/whatsapp';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const state = await getTrackerState();
    const metrics = computeMetrics(state);
    let whatsapp = { configured: false, state: 'unknown', isConnected: false };
    try {
      whatsapp = await getWhatsAppState();
    } catch (err) {
      whatsapp = { configured: true, state: 'error', isConnected: false, error: err.message };
    }

    return NextResponse.json({
      success: true,
      state,
      metrics,
      whatsapp,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to load tracker state' },
      { status: 500 }
    );
  }
}

export async function PATCH(req) {
  try {
    const body = await req.json();

    if (body.action === 'reset_lock') {
      const current = await getTrackerState();
      const updated = await saveTrackerState({
        ...current,
        milestoneAlertSent: false,
        milestoneAlertSentAt: null,
        milestoneAlertValue: null,
        milestoneMessageId: null,
        logs: [
          ...(current.logs || []),
          {
            at: new Date().toISOString(),
            type: 'info',
            message: 'WhatsApp auto-alert lock reset manually.',
          },
        ],
      });
      return NextResponse.json({
        success: true,
        state: updated,
        metrics: computeMetrics(updated),
      });
    }

    if (body.action === 'reset_default') {
      const def = createDefaultState();
      const saved = await saveTrackerState(def);
      return NextResponse.json({
        success: true,
        state: saved,
        metrics: computeMetrics(saved),
      });
    }

    const current = await getTrackerState();
    const partial = {};

    if (body.targetMt !== undefined) {
      const t = Number(body.targetMt);
      if (Number.isFinite(t) && t > 0) partial.targetMt = round2(t);
    }

    if (body.openingMt !== undefined) {
      const o = Number(body.openingMt);
      if (Number.isFinite(o) && o >= 0) partial.openingMt = round2(o);
    }

    if (body.vinodPhone !== undefined && String(body.vinodPhone).trim()) {
      partial.vinodPhone = String(body.vinodPhone).trim();
    }

    if (Array.isArray(body.rows)) {
      partial.rows = body.rows.map((r) => ({
        time: String(r.time),
        hourlyMt:
          r.hourlyMt === '' || r.hourlyMt === null || r.hourlyMt === undefined
            ? null
            : round2(Number(r.hourlyMt)),
      }));
    } else if (body.time !== undefined) {
      partial.rows = current.rows.map((r) => {
        if (r.time !== body.time) return r;
        const val =
          body.hourlyMt === '' || body.hourlyMt === null || body.hourlyMt === undefined
            ? null
            : round2(Number(body.hourlyMt));
        return { ...r, hourlyMt: val };
      });
    }

    const result = await applyTrackerUpdateAndCheckMilestone(
      partial,
      body.updatedBy || 'Live Table Update'
    );

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update tracker' },
      { status: 500 }
    );
  }
}
