import * as XLSX from 'xlsx';
import { computeMetrics, round2 } from '@/lib/trackerStore';

function parseNum(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = String(val).replace(/,/g, '').replace(/[^\d.-]/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function normalizeTimeLabel(raw) {
  if (raw === null || raw === undefined || raw === '') return null;

  // Excel serial time fraction (e.g., 0.375 -> 09:00)
  if (typeof raw === 'number' && raw >= 0 && raw <= 1) {
    const totalMinutes = Math.round(raw * 24 * 60);
    const hrs = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    if (hrs === 0 && mins === 0) return '24:00';
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }

  const str = String(raw).trim();
  const timeMatch = str.match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?$/);
  if (timeMatch) {
    const hh = String(Number(timeMatch[1])).padStart(2, '0');
    const mm = timeMatch[2];
    return `${hh}:${mm}`;
  }

  return null;
}

function isPreviousDateRow(raw) {
  if (raw === null || raw === undefined) return false;
  const str = String(raw).trim().toLowerCase();
  if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(str)) return true;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return true;
  if (str.includes('30.12') || str.includes('opening') || str.includes('previous')) return true;
  return false;
}

/**
 * Parses a 2D array of spreadsheet cells into updates for the Mission 2,000 MT tracker.
 */
export function parseMatrixToTrackerUpdate(matrix, currentState) {
  if (!Array.isArray(matrix) || matrix.length === 0) {
    throw new Error('Spreadsheet is empty.');
  }

  let targetMt = currentState.targetMt;
  let openingMt = currentState.openingMt;
  let previousDateLabel = currentState.previousDateLabel;
  const rowMap = new Map(currentState.rows.map((r) => [r.time, r.hourlyMt]));

  let timeColIdx = 0;
  let hourlyColIdx = 1;
  let cumulativeColIdx = 2;
  let foundHeader = false;
  let detectedSummaryCumulative = null;

  for (let r = 0; r < matrix.length; r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    const cells = row.map((c) => (c === null || c === undefined ? '' : String(c).trim()));
    const rowJoined = cells.join(' ').toLowerCase();

    // Detect Target value row: e.g. "Group Target (MT),,Target value,2000"
    const targetIdx = cells.findIndex((c) => c.toLowerCase().includes('target value'));
    if (targetIdx !== -1) {
      for (let j = targetIdx + 1; j < cells.length; j++) {
        const parsed = parseNum(cells[j]);
        if (parsed && parsed > 0) {
          targetMt = parsed;
          break;
        }
      }
    }

    // Detect banner summary text like "1,988.20 MT  |  99.41% ACHIEVED"
    for (const c of cells) {
      const m = c.match(/([\d,]+\.\d+|[\d,]+)\s*MT\s*\|\s*[\d.]+%/i);
      if (m) {
        const n = parseNum(m[1]);
        if (n !== null) detectedSummaryCumulative = n;
      }
    }

    // Detect table header row: "Time,4 Plants / Hour,Cumulative MT,Balance MT"
    if (rowJoined.includes('time') && (rowJoined.includes('cumulative') || rowJoined.includes('hour') || rowJoined.includes('plant'))) {
      foundHeader = true;
      cells.forEach((cell, idx) => {
        const low = cell.toLowerCase();
        if (low === 'time' || low.includes('hour/date')) timeColIdx = idx;
        else if (low.includes('4 plants') || low.includes('/ hour') || low.includes('hourly')) hourlyColIdx = idx;
        else if (low.includes('cumulative')) cumulativeColIdx = idx;
      });
      continue;
    }

    const firstCell = row[timeColIdx];
    const firstStr = firstCell !== null && firstCell !== undefined ? String(firstCell).trim() : '';
    const firstLower = firstStr.toLowerCase();

    if (firstLower === 'total') {
      const cumVal = parseNum(row[cumulativeColIdx]);
      if (cumVal !== null) detectedSummaryCumulative = cumVal;
      continue;
    }

    // Opening / previous day row (e.g. 30.12.2026)
    if (isPreviousDateRow(firstCell)) {
      const val = parseNum(row[hourlyColIdx]) ?? parseNum(row[cumulativeColIdx]);
      if (val !== null) {
        previousDateLabel = firstStr;
        openingMt = round2(val);
      }
      continue;
    }

    // Hourly row (09:00 .. 24:00)
    const normalizedTime = normalizeTimeLabel(firstCell);
    if (normalizedTime && (foundHeader || rowMap.has(normalizedTime))) {
      const hourlyVal = parseNum(row[hourlyColIdx]);
      const cumVal = parseNum(row[cumulativeColIdx]);

      if (hourlyVal !== null) {
        rowMap.set(normalizedTime, round2(hourlyVal));
      } else if (cumVal !== null) {
        // Compute hourly delta from running cumulative if hourly cell was blank
        let runningBefore = openingMt;
        for (const [t, v] of rowMap.entries()) {
          if (t === normalizedTime) break;
          if (v !== null) runningBefore = round2(runningBefore + v);
        }
        rowMap.set(normalizedTime, round2(cumVal - runningBefore));
      } else {
        rowMap.set(normalizedTime, null);
      }
    }
  }

  const nextRows = Array.from(rowMap.entries()).map(([time, hourlyMt]) => ({
    time,
    hourlyMt,
  }));

  // If the uploaded sheet had no hourly entries but gave a higher summary Cumulative MT, preserve openingMt alignment
  const hasAnyHourly = nextRows.some((r) => r.hourlyMt !== null);
  if (!hasAnyHourly && detectedSummaryCumulative !== null && detectedSummaryCumulative > openingMt) {
    openingMt = round2(detectedSummaryCumulative);
  }

  return {
    targetMt: round2(targetMt),
    previousDateLabel,
    openingMt: round2(openingMt),
    rows: nextRows,
  };
}

export function parseSpreadsheetBuffer(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('No worksheet found in uploaded file.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '' });
  return matrix;
}

export function parsePastedSpreadsheetText(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    throw new Error('Pasted text is empty.');
  }

  const hasTabs = lines.some((l) => l.includes('\t'));
  if (hasTabs) {
    return lines.map((line) => line.split('\t').map((cell) => cell.trim()));
  }

  const workbook = XLSX.read(lines.join('\n'), { type: 'string' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  return XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '' });
}

export function buildWorkbookBuffer(state) {
  const metrics = computeMetrics(state);
  const aoa = [
    [state.headerLabel, '', '', ''],
    [state.title, '', '', ''],
    [state.subtitle, '', '', ''],
    ['THE FINAL COUNTDOWN IS ON!', '', '', ''],
    ['Group Target (MT)', '', 'Target value', metrics.targetMt],
    [`${metrics.cumulativeMt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MT  |  ${metrics.percentage.toFixed(2)}% ACHIEVED`, '', '', ''],
    [metrics.isMilestoneReached ? 'TARGET ACHIEVED — WE MADE HISTORY!' : `${metrics.balanceMt.toFixed(2)} MT TO MAKE HISTORY`, '', '', ''],
    ['■■■■■■■■■■■■■■■■■■■■■■■■□', '', '', ''],
    ['Time', '4 Plants / Hour', 'Cumulative MT', 'Balance MT'],
    [state.previousDateLabel, metrics.openingMt, metrics.openingMt, round2(metrics.targetMt - metrics.openingMt)],
    ...metrics.computedRows.map((r) => [
      r.time,
      r.hourlyMt === null ? '' : r.hourlyMt,
      r.cumulativeMt === null ? '' : r.cumulativeMt,
      r.balanceMt === null ? '' : r.balanceMt,
    ]),
    ['TOTAL', metrics.todayTotal, metrics.cumulativeMt, metrics.rawBalanceMt],
    ['Every plant counts. Every effort matters.', '', '', ''],
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 22 }, { wch: 18 }, { wch: 18 }, { wch: 16 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'MISSION 2000 MT');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}
