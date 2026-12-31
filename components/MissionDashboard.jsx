'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RefreshCw,
  RotateCcw,
  Save,
  Trophy,
  Wifi,
  WifiOff,
} from 'lucide-react';

function fmt2(n) {
  return Number(n || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function MissionDashboard({ initialData }) {
  const [state, setState] = useState(initialData.state);
  const [whatsapp, setWhatsapp] = useState(initialData.whatsapp);

  const [draftOpening, setDraftOpening] = useState(String(initialData.state.openingMt ?? 1980.6));
  const [draftTarget, setDraftTarget] = useState(String(initialData.state.targetMt ?? 2000));
  const [draftRows, setDraftRows] = useState(
    initialData.state.rows.map((r) => ({
      time: r.time,
      hourlyMt: r.hourlyMt === null || r.hourlyMt === undefined ? '' : String(r.hourlyMt),
    }))
  );

  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState(null);

  const applyServerPayload = useCallback((data) => {
    if (!data?.state) return;
    setState(data.state);
    if (data.whatsapp) setWhatsapp(data.whatsapp);
    setDraftOpening(String(data.state.openingMt ?? 1980.6));
    setDraftTarget(String(data.state.targetMt ?? 2000));
    setDraftRows(
      data.state.rows.map((r) => ({
        time: r.time,
        hourlyMt: r.hourlyMt === null || r.hourlyMt === undefined ? '' : String(r.hourlyMt),
      }))
    );
  }, []);

  const refreshData = useCallback(async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/tracker', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        applyServerPayload(data);
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Refresh failed.' });
    } finally {
      setBusy(false);
    }
  }, [applyServerPayload]);

  const livePreview = useMemo(() => {
    const target = Number(draftTarget) > 0 ? Number(draftTarget) : 2000;
    const opening = Number(draftOpening) || 0;
    let running = opening;
    let todayTotal = 0;

    const rows = draftRows.map((r) => {
      const num = r.hourlyMt.trim() === '' ? null : Number(r.hourlyMt);
      const valid =
        num !== null && Number.isFinite(num)
          ? Math.round((num + Number.EPSILON) * 100) / 100
          : null;
      if (valid !== null) {
        todayTotal = Math.round((todayTotal + valid + Number.EPSILON) * 100) / 100;
        running = Math.round((running + valid + Number.EPSILON) * 100) / 100;
      }
      return {
        time: r.time,
        hourlyMt: valid,
        cumulativeMt: valid !== null ? running : null,
        balanceMt:
          valid !== null ? Math.round((target - running + Number.EPSILON) * 100) / 100 : null,
      };
    });

    const cumulativeMt = Math.round((opening + todayTotal + Number.EPSILON) * 100) / 100;
    const balanceMt = Math.max(
      0,
      Math.round((target - cumulativeMt + Number.EPSILON) * 100) / 100
    );
    const rawBalanceMt = Math.round((target - cumulativeMt + Number.EPSILON) * 100) / 100;
    const percentage = Math.round(((cumulativeMt / target) * 100 + Number.EPSILON) * 100) / 100;

    return {
      targetMt: target,
      openingMt: opening,
      todayTotal,
      cumulativeMt,
      balanceMt,
      rawBalanceMt,
      percentage,
      isMilestoneReached: cumulativeMt >= target,
      rows,
    };
  }, [draftOpening, draftRows, draftTarget]);

  const isDirty = useMemo(() => {
    if (String(state.openingMt) !== draftOpening) return true;
    if (String(state.targetMt) !== draftTarget) return true;
    return state.rows.some((r, idx) => {
      const cur = r.hourlyMt === null || r.hourlyMt === undefined ? '' : String(r.hourlyMt);
      return cur !== (draftRows[idx]?.hourlyMt ?? '');
    });
  }, [draftOpening, draftRows, draftTarget, state]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 9000);
    return () => clearTimeout(t);
  }, [banner]);

  async function handleSaveTable(e) {
    if (e) e.preventDefault();
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch('/api/tracker', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          openingMt: Number(draftOpening),
          targetMt: Number(draftTarget),
          rows: draftRows.map((r) => ({
            time: r.time,
            hourlyMt: r.hourlyMt.trim() === '' ? null : Number(r.hourlyMt),
          })),
          updatedBy: 'Sheet Update',
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Save failed.');
      applyServerPayload(data);

      if (data.alertTriggered) {
        setBanner({
          type: 'success',
          text: `🎉 ${fmt2(data.metrics.cumulativeMt)} MT! Celebration WhatsApp sent to Mr. Niranjan!`,
        });
      } else if (data.alertResult?.success === false) {
        setBanner({
          type: 'error',
          text: `Saved ${fmt2(data.metrics.cumulativeMt)} MT, but WhatsApp send failed: ${data.alertResult.error}`,
        });
      } else {
        setBanner({
          type: 'info',
          text: `Saved: ${fmt2(data.metrics.cumulativeMt)} MT (${data.metrics.percentage.toFixed(2)}%).`,
        });
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(action) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch('/api/tracker', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Reset failed.');
      applyServerPayload(data);
      setBanner({
        type: 'info',
        text:
          action === 'reset_lock'
            ? 'Auto-alert re-armed.'
            : 'Reset to initial 1,988.20 MT sheet.',
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  const progressWidth = Math.min(100, Math.max(0, livePreview.percentage));

  return (
    <div className="min-h-screen bg-[#061b11] text-slate-100">
      {/* Simple Top Bar */}
      <header className="border-b border-emerald-800/60 bg-[#072617]/90">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-400/40 bg-emerald-900/70 text-amber-300">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-semibold tracking-widest text-amber-300/90">
                {state.headerLabel}
              </div>
              <h1 className="text-base font-extrabold text-white">{state.title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                whatsapp?.isConnected
                  ? 'border-emerald-500/40 bg-emerald-950/80 text-emerald-300'
                  : 'border-rose-500/40 bg-rose-950/70 text-rose-300'
              }`}
            >
              {whatsapp?.isConnected ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              <span>
                WhatsApp {whatsapp?.isConnected ? 'Connected' : whatsapp?.state || 'Offline'}
              </span>
            </div>

            <a
              href="/api/export"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-900/60 px-2.5 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-800"
            >
              <Download className="h-3.5 w-3.5" />
              .xlsx
            </a>

            <button
              type="button"
              onClick={refreshData}
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-700 bg-emerald-950 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 py-5">
        {banner && (
          <div
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
              banner.type === 'success'
                ? 'border-amber-400/50 bg-emerald-900/90 text-amber-100'
                : banner.type === 'error'
                ? 'border-rose-500/50 bg-rose-950/80 text-rose-200'
                : 'border-emerald-600/50 bg-emerald-950/80 text-emerald-100'
            }`}
          >
            {banner.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-300" />
            )}
            <span>{banner.text}</span>
          </div>
        )}

        {/* Hero Status / Celebration Card */}
        <section className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#0b4a2b] via-[#083b21] to-[#062b18] p-6 shadow-xl">
          {livePreview.isMilestoneReached ? (
            <div className="text-center">
              <div className="text-lg font-extrabold tracking-widest text-amber-300">
                🏆 WE MADE HISTORY! 🏆
              </div>
              <div className="mt-1 text-5xl font-black text-white sm:text-6xl">
                {fmt2(livePreview.cumulativeMt)} MT
              </div>
              <div className="mt-1 text-base font-bold text-amber-300">
                {livePreview.percentage.toFixed(2)}% ACHIEVED
              </div>
              <div className="mx-auto my-4 h-1 w-full rounded-full bg-amber-300/90" />
              <div className="text-lg font-extrabold text-white sm:text-xl">
                CONGRATULATIONS! YOU MADE THIS POSSIBLE!
              </div>
              <div className="mt-1 text-sm text-amber-200/90">{state.subtitle}</div>
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
                    THE FINAL COUNTDOWN IS ON!
                  </div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                    <span className="text-4xl font-black text-white sm:text-5xl">
                      {fmt2(livePreview.cumulativeMt)} MT
                    </span>
                    <span className="text-base font-bold text-amber-300">
                      | {livePreview.percentage.toFixed(2)}% ACHIEVED
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold text-amber-200/80">Balance to Target</div>
                  <div className="text-2xl font-black text-white">
                    {fmt2(livePreview.balanceMt)} MT
                  </div>
                </div>
              </div>

              <div className="mt-4 h-3.5 w-full overflow-hidden rounded-full border border-emerald-700 bg-[#052414]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-amber-400 transition-all duration-300"
                  style={{ width: `${progressWidth}%` }}
                />
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between text-xs text-emerald-200/80">
                <span>{state.subtitle}</span>
                <span>Target: {fmt2(livePreview.targetMt)} MT</span>
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-700/50 pt-3 text-xs text-emerald-100/80">
            <div>
              {state.milestoneAlertSent ? (
                <span className="font-semibold text-amber-300">
                  ✓ Celebration WhatsApp sent to Mr. Niranjan ({fmt2(state.milestoneAlertValue)} MT)
                </span>
              ) : (
                <span>
                  ⚡ Auto WhatsApp armed for <strong className="text-amber-300">Mr. Niranjan</strong> at{' '}
                  <strong className="text-white">{fmt2(livePreview.targetMt)} MT</strong>
                </span>
              )}
            </div>

            {state.milestoneAlertSent && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleReset('reset_lock')}
                className="text-amber-300 underline hover:text-amber-200"
              >
                Re-arm alert
              </button>
            )}
          </div>
        </section>

        {/* Simple Excel-Style Production Table */}
        <section className="rounded-2xl border border-emerald-800/70 bg-[#082416] p-5 shadow-xl">
          <form onSubmit={handleSaveTable}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="flex items-center gap-2">
                  <span className="font-semibold text-emerald-200">Target (MT):</span>
                  <input
                    type="number"
                    step="0.01"
                    value={draftTarget}
                    onChange={(e) => setDraftTarget(e.target.value)}
                    className="w-24 rounded-lg border border-emerald-700 bg-[#05180e] px-2.5 py-1 font-mono font-bold text-white focus:border-amber-400 focus:outline-none"
                  />
                </label>

                <label className="flex items-center gap-2">
                  <span className="font-semibold text-emerald-200">
                    {state.previousDateLabel}:
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={draftOpening}
                    onChange={(e) => setDraftOpening(e.target.value)}
                    className="w-28 rounded-lg border border-emerald-700 bg-[#05180e] px-2.5 py-1 font-mono font-bold text-white focus:border-amber-400 focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleReset('reset_default')}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-800 bg-[#05180e] px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>

                <button
                  type="submit"
                  disabled={busy}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold shadow transition ${
                    isDirty
                      ? 'bg-amber-400 text-emerald-950 hover:bg-amber-300'
                      : 'bg-emerald-600 text-white hover:bg-emerald-500'
                  } disabled:opacity-50`}
                >
                  <Save className="h-4 w-4" />
                  {busy ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-emerald-800/80">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#061c11] text-xs uppercase tracking-wider text-emerald-300">
                  <tr>
                    <th className="px-4 py-2.5">Time</th>
                    <th className="px-4 py-2.5">4 Plants / Hour</th>
                    <th className="px-4 py-2.5 text-right">Cumulative MT</th>
                    <th className="px-4 py-2.5 text-right">Balance MT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-900/60">
                  <tr className="bg-emerald-950/40 text-emerald-100">
                    <td className="px-4 py-2 font-semibold">{state.previousDateLabel}</td>
                    <td className="px-4 py-2 font-mono text-emerald-300">
                      {fmt2(livePreview.openingMt)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono font-semibold">
                      {fmt2(livePreview.openingMt)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-emerald-300">
                      {fmt2(livePreview.targetMt - livePreview.openingMt)}
                    </td>
                  </tr>

                  {livePreview.rows.map((row, idx) => {
                    const hitRow =
                      row.cumulativeMt !== null && row.cumulativeMt >= livePreview.targetMt;
                    return (
                      <tr
                        key={row.time}
                        className={
                          hitRow
                            ? 'bg-amber-500/15'
                            : idx % 2 === 0
                            ? 'bg-[#082416]'
                            : 'bg-[#072013]'
                        }
                      >
                        <td className="px-4 py-1.5 font-mono font-semibold text-emerald-100">
                          {row.time}
                        </td>
                        <td className="px-4 py-1.5">
                          <input
                            type="number"
                            step="0.01"
                            placeholder="—"
                            value={draftRows[idx]?.hourlyMt ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftRows((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, hourlyMt: val } : item
                                )
                              );
                            }}
                            className="w-32 rounded-lg border border-emerald-800 bg-[#05180e] px-2.5 py-1 font-mono text-sm font-semibold text-white placeholder:text-emerald-700 focus:border-amber-400 focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-1.5 text-right font-mono font-bold">
                          {row.cumulativeMt !== null ? (
                            <span className={hitRow ? 'text-amber-300' : 'text-white'}>
                              {fmt2(row.cumulativeMt)}
                            </span>
                          ) : (
                            <span className="text-emerald-700">—</span>
                          )}
                        </td>
                        <td className="px-4 py-1.5 text-right font-mono">
                          {row.balanceMt !== null ? (
                            <span
                              className={
                                row.balanceMt <= 0
                                  ? 'font-bold text-amber-300'
                                  : 'text-emerald-200'
                              }
                            >
                              {row.balanceMt <= 0
                                ? `✓ +${fmt2(Math.abs(row.balanceMt))}`
                                : fmt2(row.balanceMt)}
                            </span>
                          ) : (
                            <span className="text-emerald-700">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t-2 border-amber-400/40 bg-[#061c11] font-bold text-white">
                  <tr>
                    <td className="px-4 py-2.5 text-amber-300">TOTAL</td>
                    <td className="px-4 py-2.5 font-mono text-emerald-300">
                      {fmt2(livePreview.todayTotal)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-amber-300">
                      {fmt2(livePreview.cumulativeMt)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      {livePreview.rawBalanceMt <= 0
                        ? `✓ +${fmt2(Math.abs(livePreview.rawBalanceMt))}`
                        : fmt2(livePreview.rawBalanceMt)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
