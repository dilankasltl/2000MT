import { NextResponse } from 'next/server';
import { getTrackerState, round2 } from '@/lib/trackerStore';
import { applyTrackerUpdateAndCheckMilestone } from '@/lib/milestoneController';
import {
  parseMatrixToTrackerUpdate,
  parsePastedSpreadsheetText,
  parseSpreadsheetBuffer,
} from '@/lib/excelParser';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    const contentType = req.headers.get('content-type') || '';
    const current = await getTrackerState();

    // Optional secret protection for external Excel VBA / Google Apps Script webhooks
    const expectedSecret = process.env.SYNC_WEBHOOK_SECRET;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file');
      if (!file) {
        return NextResponse.json({ success: false, error: 'No Excel or CSV file provided.' }, { status: 400 });
      }
      const arrayBuffer = await file.arrayBuffer();
      const matrix = parseSpreadsheetBuffer(Buffer.from(arrayBuffer));
      const parsedUpdate = parseMatrixToTrackerUpdate(matrix, current);
      const result = await applyTrackerUpdateAndCheckMilestone(
        parsedUpdate,
        `Excel/CSV Upload (${file.name || 'file'})`
      );
      return NextResponse.json({ success: true, ...result });
    }

    const body = await req.json();

    if (expectedSecret && body.secret !== expectedSecret && body.source === 'webhook') {
      return NextResponse.json({ success: false, error: 'Invalid webhook secret.' }, { status: 401 });
    }

    if (body.pastedText) {
      const matrix = parsePastedSpreadsheetText(body.pastedText);
      const parsedUpdate = parseMatrixToTrackerUpdate(matrix, current);
      const result = await applyTrackerUpdateAndCheckMilestone(parsedUpdate, 'Excel/CSV Paste Sync');
      return NextResponse.json({ success: true, ...result });
    }

    // Direct JSON webhook from Excel VBA or Google Apps Script
    const partial = {};
    if (body.targetMt !== undefined && Number(body.targetMt) > 0) {
      partial.targetMt = round2(Number(body.targetMt));
    }
    if (body.openingMt !== undefined && Number.isFinite(Number(body.openingMt))) {
      partial.openingMt = round2(Number(body.openingMt));
    }
    if (Array.isArray(body.rows)) {
      const incomingMap = new Map(
        body.rows.map((r) => [
          String(r.time).trim(),
          r.hourlyMt === '' || r.hourlyMt === null || r.hourlyMt === undefined
            ? null
            : round2(Number(r.hourlyMt)),
        ])
      );
      partial.rows = current.rows.map((r) =>
        incomingMap.has(r.time) ? { time: r.time, hourlyMt: incomingMap.get(r.time) } : r
      );
    } else if (body.cumulativeMt !== undefined && Number.isFinite(Number(body.cumulativeMt))) {
      // If an external Excel webhook pushes only the new Cumulative MT total, record delta in next open slot
      const targetCum = round2(Number(body.cumulativeMt));
      const baseOpening = partial.openingMt ?? current.openingMt;
      const existingSum = current.rows.reduce((acc, r) => acc + (r.hourlyMt || 0), 0);
      const currentCum = round2(baseOpening + existingSum);
      const delta = round2(targetCum - currentCum);
      const nextSlotIdx = current.rows.findIndex((r) => r.hourlyMt === null);
      if (delta !== 0) {
        if (nextSlotIdx !== -1) {
          partial.rows = current.rows.map((r, idx) =>
            idx === nextSlotIdx ? { ...r, hourlyMt: delta } : r
          );
        } else {
          partial.openingMt = round2(baseOpening + delta);
        }
      }
    }

    const result = await applyTrackerUpdateAndCheckMilestone(
      partial,
      body.updatedBy || 'External Sheet Webhook'
    );
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message || 'Spreadsheet sync failed' },
      { status: 400 }
    );
  }
}
