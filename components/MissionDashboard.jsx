'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Code2,
  Copy,
  Download,
  FileSpreadsheet,
  LockOpen,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Trophy,
  Upload,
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
  const [metrics, setMetrics] = useState(initialData.metrics);
  const [whatsapp, setWhatsapp] = useState(initialData.whatsapp);

  const [draftOpening, setDraftOpening] = useState(String(initialData.state.openingMt ?? 1980.6));
  const [draftTarget, setDraftTarget] = useState(String(initialData.state.targetMt ?? 2000));
  const [draftVinodPhone, setDraftVinodPhone] = useState(initialData.state.vinodPhone || '+919003874004');
  const [draftRows, setDraftRows] = useState(
    initialData.state.rows.map((r) => ({
      time: r.time,
      hourlyMt: r.hourlyMt === null || r.hourlyMt === undefined ? '' : String(r.hourlyMt),
    }))
  );

  const [pastedText, setPastedText] = useState('');
  const [testPhone, setTestPhone] = useState(initialData.state.vinodPhone || '+919003874004');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState(null);
  const [showWebhookCode, setShowWebhookCode] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);

  const applyServerPayload = useCallback((data) => {
    if (!data?.state || !data?.metrics) return;
    setState(data.state);
    setMetrics(data.metrics);
    if (data.whatsapp) setWhatsapp(data.whatsapp);
    setDraftOpening(String(data.state.openingMt ?? 1980.6));
    setDraftTarget(String(data.state.targetMt ?? 2000));
    setDraftVinodPhone(data.state.vinodPhone || '+919003874004');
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

  // Live preview metrics while typing before save
  const livePreview = useMemo(() => {
    const target = Number(draftTarget) > 0 ? Number(draftTarget) : 2000;
    const opening = Number(draftOpening) || 0;
    let running = opening;
    let todayTotal = 0;

    const rows = draftRows.map((r) => {
      const num = r.hourlyMt.trim() === '' ? null : Number(r.hourlyMt);
      const valid = num !== null && Number.isFinite(num) ? Math.round((num + Number.EPSILON) * 100) / 100 : null;
      if (valid !== null) {
        todayTotal = Math.round((todayTotal + valid + Number.EPSILON) * 100) / 100;
        running = Math.round((running + valid + Number.EPSILON) * 100) / 100;
      }
      return {
        time: r.time,
        hourlyMt: valid,
        cumulativeMt: valid !== null ? running : null,
        balanceMt: valid !== null ? Math.round((target - running + Number.EPSILON) * 100) / 100 : null,
      };
    });

    const cumulativeMt = Math.round((opening + todayTotal + Number.EPSILON) * 100) / 100;
    const balanceMt = Math.max(0, Math.round((target - cumulativeMt + Number.EPSILON) * 100) / 100);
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
    if ((state.vinodPhone || '') !== draftVinodPhone) return true;
    return state.rows.some((r, idx) => {
      const cur = r.hourlyMt === null || r.hourlyMt === undefined ? '' : String(r.hourlyMt);
      return cur !== (draftRows[idx]?.hourlyMt ?? '');
    });
  }, [draftOpening, draftRows, draftTarget, draftVinodPhone, state]);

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
          vinodPhone: draftVinodPhone,
          rows: draftRows.map((r) => ({
            time: r.time,
            hourlyMt: r.hourlyMt.trim() === '' ? null : Number(r.hourlyMt),
          })),
          updatedBy: 'Live Table Save',
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Save failed.');
      applyServerPayload(data);

      if (data.alertTriggered) {
        setBanner({
          type: 'success',
          text: `🎉 2,000 MT HIT! Celebration WhatsApp banner automatically sent to Mr. Vinod (${data.alertResult?.recipient})!`,
        });
      } else if (data.alertResult?.success === false) {
        setBanner({
          type: 'error',
          text: `Saved ${fmt2(data.metrics.cumulativeMt)} MT, but WhatsApp send failed: ${data.alertResult.error}`,
        });
      } else {
        setBanner({
          type: 'info',
          text: `Saved! Cumulative MT is ${fmt2(data.metrics.cumulativeMt)} MT (${data.metrics.percentage.toFixed(2)}%).`,
        });
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleFileUpload(file) {
    if (!file) return;
    setBusy(true);
    setBanner(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/sync', {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Excel upload failed.');
      applyServerPayload(data);

      if (data.alertTriggered) {
        setBanner({
          type: 'success',
          text: `🎉 Excel synced (${fmt2(data.metrics.cumulativeMt)} MT) & WhatsApp banner auto-sent to Mr. Vinod!`,
        });
      } else {
        setBanner({
          type: 'info',
          text: `Synced "${file.name}": Cumulative ${fmt2(data.metrics.cumulativeMt)} MT (${data.metrics.percentage.toFixed(2)}%).`,
        });
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handlePasteSync() {
    if (!pastedText.trim()) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pastedText }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Paste sync failed.');
      applyServerPayload(data);
      setPastedText('');

      if (data.alertTriggered) {
        setBanner({
          type: 'success',
          text: `🎉 Pasted data reached ${fmt2(data.metrics.cumulativeMt)} MT! WhatsApp banner auto-sent to Mr. Vinod!`,
        });
      } else {
        setBanner({
          type: 'info',
          text: `Synced pasted sheet: Cumulative ${fmt2(data.metrics.cumulativeMt)} MT (${data.metrics.percentage.toFixed(2)}%).`,
        });
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleSendWhatsApp({ previewMt, markSent }) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch('/api/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: testPhone,
          previewMt,
          markSent,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'WhatsApp send failed.');
      applyServerPayload(data);
      setBanner({
        type: 'success',
        text: `WhatsApp banner (${fmt2(previewMt)} MT) sent to ${data.result.recipient} (${data.result.method})!`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleResetAction(action) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch('/api/tracker', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Action failed.');
      applyServerPayload(data);
      setBanner({
        type: 'info',
        text:
          action === 'reset_lock'
            ? 'Auto-alert lock cleared. Next time MT >= Target, WhatsApp will auto-send.'
            : 'Tracker reset to initial 1,988.20 MT sheet state.',
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  const progressWidth = Math.min(100, Math.max(0, livePreview.percentage));
  const bannerPreviewMt = livePreview.isMilestoneReached ? livePreview.cumulativeMt : Math.max(2000.2, livePreview.cumulativeMt);
  const bannerUrl = `/api/milestone-banner?mt=${encodeURIComponent(bannerPreviewMt.toFixed(2))}&target=${encodeURIComponent(livePreview.targetMt)}`;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-app.vercel.app';
  const appsScriptSnippet = `function onEdit(e) {
  var sheet = e.source.getActiveSheet();
  var data = sheet.getDataRange().getValues();
  var csv = data.map(function(r){ return r.join(","); }).join("\\n");
  UrlFetchApp.fetch("${origin}/api/sync", {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({ pastedText: csv })
  });
}`;

  const vbaSnippet = `Sub SyncMission2000MT()
  Dim http As Object, cumVal As Double, payload As String
  cumVal = Range("C27").Value ' <-- Change to your Cumulative MT cell
  Set http = CreateObject("MSXML2.XMLHTTP")
  http.Open "POST", "${origin}/api/sync", False
  http.setRequestHeader "Content-Type", "application/json"
  payload = "{""cumulativeMt"":" & Replace(CStr(cumVal), ",", ".") & ",""updatedBy"":""Excel Macro""}"
  http.Send payload
End Sub`;

  return (
    <div className="min-h-screen bg-[#061b11] text-slate-100">
      {/* Top Bar */}
      <header className="border-b border-emerald-800/60 bg-[#072617]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/40 bg-emerald-900/70 text-amber-300 shadow">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-semibold tracking-widest text-amber-300/90">
                {state.headerLabel}
              </div>
              <h1 className="text-lg font-extrabold tracking-tight text-white">
                {state.title}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                whatsapp?.isConnected
                  ? 'border-emerald-500/40 bg-emerald-950/80 text-emerald-300'
                  : 'border-rose-500/40 bg-rose-950/70 text-rose-300'
              }`}
            >
              {whatsapp?.isConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              <span>
                WhatsApp {whatsapp?.isConnected ? `Online (${whatsapp.senderPhone})` : whatsapp?.state || 'Offline'}
              </span>
            </div>

            <a
              href="/api/export"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-900/60 px-3 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-800"
            >
              <Download className="h-3.5 w-3.5" />
              Export .xlsx
            </a>

            <button
              type="button"
              onClick={refreshData}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-950 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Alert Banner */}
        {banner && (
          <div
            className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
              banner.type === 'success'
                ? 'border-amber-400/50 bg-emerald-900/90 text-amber-100'
                : banner.type === 'error'
                ? 'border-rose-500/50 bg-rose-950/80 text-rose-200'
                : 'border-emerald-600/50 bg-emerald-950/80 text-emerald-100'
            }`}
          >
            {banner.type === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            )}
            <div className="font-medium">{banner.text}</div>
          </div>
        )}

        {/* Hero Status Card */}
        <section className="overflow-hidden rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#0b4a2b] via-[#083b21] to-[#062b18] p-6 shadow-2xl">
          {livePreview.isMilestoneReached ? (
            <div className="text-center">
              <div className="inline-flex items-center gap-2 text-lg font-extrabold tracking-widest text-amber-300 sm:text-xl">
                <span>🏆</span>
                <span>WE MADE HISTORY!</span>
                <span>🏆</span>
              </div>
              <div className="mt-2 text-5xl font-black tracking-tight text-white sm:text-6xl">
                {fmt2(livePreview.cumulativeMt)} MT
              </div>
              <div className="mt-1 text-lg font-bold text-amber-300">
                {livePreview.percentage.toFixed(2)}% ACHIEVED
              </div>
              <div className="mx-auto my-5 h-1 w-full max-w-2xl rounded-full bg-amber-300/90" />
              <div className="text-lg font-extrabold tracking-wide text-white sm:text-2xl">
                CONGRATULATIONS! YOU MADE THIS POSSIBLE!
              </div>
              <p className="mt-1 text-sm font-medium text-amber-200/90">{state.subtitle}</p>
            </div>
          ) : (
            <div className="grid items-center gap-6 md:grid-cols-3">
              <div className="md:col-span-2">
                <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
                  THE FINAL COUNTDOWN IS ON!
                </div>
                <div className="mt-1 flex flex-wrap items-baseline gap-3">
                  <span className="text-4xl font-black text-white sm:text-5xl">
                    {fmt2(livePreview.cumulativeMt)} MT
                  </span>
                  <span className="text-lg font-bold text-amber-300">
                    | {livePreview.percentage.toFixed(2)}% ACHIEVED
                  </span>
                </div>
                <p className="mt-1 text-sm text-emerald-100/80">{state.subtitle}</p>

                <div className="mt-4">
                  <div className="h-4 w-full overflow-hidden rounded-full border border-emerald-700/80 bg-[#052414]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-amber-400 transition-all duration-500"
                      style={{ width: `${progressWidth}%` }}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between text-xs font-semibold text-emerald-200">
                    <span>Opening ({state.previousDateLabel}): {fmt2(livePreview.openingMt)} MT</span>
                    <span>Today Added: +{fmt2(livePreview.todayTotal)} MT</span>
                    <span>Target: {fmt2(livePreview.targetMt)} MT</span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-amber-400/30 bg-[#052816]/80 p-4 text-center">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300/90">
                  Remaining to Make History
                </div>
                <div className="mt-1 text-3xl font-black text-white">
                  {fmt2(livePreview.balanceMt)} MT
                </div>
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-600/50 bg-emerald-950 px-3 py-1 text-xs font-semibold text-emerald-200">
                  <MessageSquare className="h-3.5 w-3.5 text-amber-300" />
                  <span>
                    {state.milestoneAlertSent
                      ? `Sent to Mr. Vinod`
                      : `Armed for Mr. Vinod (${state.vinodPhone})`}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Auto-alert status strip */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-700/50 pt-3 text-xs text-emerald-100/80">
            <div>
              {state.milestoneAlertSent ? (
                <span className="font-semibold text-amber-300">
                  ✓ Milestone WhatsApp sent ({fmt2(state.milestoneAlertValue)} MT) on{' '}
                  {new Date(state.milestoneAlertSentAt).toLocaleString()}
                  {state.milestoneMessageId ? ` • ID: ${state.milestoneMessageId}` : ''}
                </span>
              ) : (
                <span>
                  ⚡ Auto-Trigger Armed: As soon as Cumulative MT reaches{' '}
                  <strong className="text-white">{fmt2(livePreview.targetMt)} MT</strong>, WhatsApp banner
                  automatically sends to <strong className="text-amber-300">Mr. Vinod ({state.vinodPhone})</strong>.
                </span>
              )}
            </div>
            <div>Last updated: {state.lastUpdatedBy}</div>
          </div>
        </section>

        {/* Main Workspace */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Live Hourly Sheet */}
          <section className="rounded-2xl border border-emerald-800/70 bg-[#082416] p-5 shadow-xl lg:col-span-7">
            <form onSubmit={handleSaveTable}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-800/60 pb-4">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-white">
                    <FileSpreadsheet className="h-4 w-4 text-amber-300" />
                    Hourly Production Sheet
                  </h2>
                  <p className="text-xs text-emerald-200/70">
                    Update hourly MT values directly here and click Save to recalculate &amp; trigger WhatsApp at 2,000 MT.
                  </p>
                </div>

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
                  {isDirty ? 'Save & Check 2,000 MT' : 'Save Sheet'}
                </button>
              </div>

              {/* Target & Opening Row */}
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <label className="block rounded-xl border border-emerald-800 bg-[#061c11] p-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80">
                    Group Target (MT)
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={draftTarget}
                    onChange={(e) => setDraftTarget(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-emerald-700 bg-[#092919] px-2.5 py-1.5 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
                  />
                </label>

                <label className="block rounded-xl border border-emerald-800 bg-[#061c11] p-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80">
                    Opening ({state.previousDateLabel})
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={draftOpening}
                    onChange={(e) => setDraftOpening(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-emerald-700 bg-[#092919] px-2.5 py-1.5 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
                  />
                </label>

                <label className="block rounded-xl border border-emerald-800 bg-[#061c11] p-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80">
                    Mr. Vinod WhatsApp
                  </span>
                  <input
                    type="text"
                    value={draftVinodPhone}
                    onChange={(e) => setDraftVinodPhone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-emerald-700 bg-[#092919] px-2.5 py-1.5 text-sm font-bold text-amber-200 focus:border-amber-400 focus:outline-none"
                  />
                </label>
              </div>

              {/* Table */}
              <div className="mt-4 overflow-x-auto rounded-xl border border-emerald-800/80">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#061c11] text-xs uppercase tracking-wider text-emerald-300">
                    <tr>
                      <th className="px-3 py-2.5">Time</th>
                      <th className="px-3 py-2.5">4 Plants / Hour (MT)</th>
                      <th className="px-3 py-2.5 text-right">Cumulative MT</th>
                      <th className="px-3 py-2.5 text-right">Balance MT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-900/60">
                    <tr className="bg-emerald-950/40 text-emerald-100">
                      <td className="px-3 py-2 font-semibold">{state.previousDateLabel}</td>
                      <td className="px-3 py-2 font-mono text-xs text-emerald-300">
                        Opening: {fmt2(livePreview.openingMt)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold">
                        {fmt2(livePreview.openingMt)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-emerald-300">
                        {fmt2(livePreview.targetMt - livePreview.openingMt)}
                      </td>
                    </tr>

                    {livePreview.rows.map((row, idx) => {
                      const hitRow = row.cumulativeMt !== null && row.cumulativeMt >= livePreview.targetMt;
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
                          <td className="px-3 py-1.5 font-mono font-semibold text-emerald-100">
                            {row.time}
                          </td>
                          <td className="px-3 py-1.5">
                            <input
                              type="number"
                              step="0.01"
                              placeholder="—"
                              value={draftRows[idx]?.hourlyMt ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraftRows((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, hourlyMt: val } : item))
                                );
                              }}
                              className="w-32 rounded-lg border border-emerald-800 bg-[#05180e] px-2.5 py-1 font-mono text-sm font-semibold text-white placeholder:text-emerald-700 focus:border-amber-400 focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono font-bold">
                            {row.cumulativeMt !== null ? (
                              <span className={hitRow ? 'text-amber-300' : 'text-white'}>
                                {fmt2(row.cumulativeMt)}
                              </span>
                            ) : (
                              <span className="text-emerald-700">—</span>
                            )}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono">
                            {row.balanceMt !== null ? (
                              <span className={row.balanceMt <= 0 ? 'font-bold text-amber-300' : 'text-emerald-200'}>
                                {row.balanceMt <= 0 ? `✓ +${fmt2(Math.abs(row.balanceMt))}` : fmt2(row.balanceMt)}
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
                      <td className="px-3 py-2.5 text-amber-300">TOTAL</td>
                      <td className="px-3 py-2.5 font-mono text-emerald-300">
                        +{fmt2(livePreview.todayTotal)} MT
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-amber-300">
                        {fmt2(livePreview.cumulativeMt)} MT
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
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

          {/* Right: Excel Sync + WhatsApp Banner Preview */}
          <div className="space-y-6 lg:col-span-5">
            {/* Excel / CSV Sync */}
            <section className="rounded-2xl border border-emerald-800/70 bg-[#082416] p-5 shadow-xl">
              <h2 className="flex items-center gap-2 text-base font-bold text-white">
                <Upload className="h-4 w-4 text-amber-300" />
                Sync Boss&apos;s Excel / CSV
              </h2>
              <p className="mt-1 text-xs text-emerald-200/70">
                Drop the updated <code className="text-amber-300">.xlsx</code> / <code className="text-amber-300">.csv</code> file
                or paste cells directly from Excel. If Cumulative MT ≥ 2,000, WhatsApp fires immediately.
              </p>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleFileUpload(f);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-5 text-center transition ${
                  dragActive
                    ? 'border-amber-400 bg-amber-400/10'
                    : 'border-emerald-700 bg-[#061c11] hover:border-amber-400/70'
                }`}
              >
                <Upload className="h-6 w-6 text-amber-300" />
                <div className="mt-2 text-xs font-semibold text-white">
                  Click to upload or drag &amp; drop Excel / CSV
                </div>
                <div className="mt-0.5 text-[11px] text-emerald-300/70">
                  Supports .xlsx, .xls, .csv (SUN TWS format)
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e.target.files?.[0])}
                />
              </div>

              <div className="mt-4">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-emerald-200">
                  <ClipboardPaste className="h-3.5 w-3.5 text-amber-300" />
                  Or Paste Copied Excel / CSV Rows
                </label>
                <textarea
                  rows={3}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Paste copied rows from Excel or CSV here..."
                  className="mt-1.5 w-full rounded-xl border border-emerald-800 bg-[#061c11] p-2.5 font-mono text-xs text-white placeholder:text-emerald-700 focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={busy || !pastedText.trim()}
                  onClick={handlePasteSync}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-600 bg-emerald-700/80 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-40"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  Sync Pasted Excel Data
                </button>
              </div>

              {/* Automatic Excel VBA / Google Sheets Webhook */}
              <div className="mt-4 border-t border-emerald-800/60 pt-3">
                <button
                  type="button"
                  onClick={() => setShowWebhookCode((v) => !v)}
                  className="flex w-full items-center justify-between text-xs font-semibold text-amber-300 hover:text-amber-200"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Code2 className="h-3.5 w-3.5" />
                    Auto-Sync from Boss&apos;s Excel VBA / Google Sheet
                  </span>
                  <span>{showWebhookCode ? 'Hide' : 'Show'}</span>
                </button>

                {showWebhookCode && (
                  <div className="mt-3 space-y-3 rounded-xl border border-emerald-800 bg-[#05160d] p-3 text-[11px]">
                    <div>
                      <div className="mb-1 flex items-center justify-between font-bold text-emerald-200">
                        <span>Google Sheets Apps Script (onEdit)</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(appsScriptSnippet);
                            setBanner({ type: 'info', text: 'Google Apps Script copied!' });
                          }}
                          className="inline-flex items-center gap-1 text-amber-300 hover:underline"
                        >
                          <Copy className="h-3 w-3" /> Copy
                        </button>
                      </div>
                      <pre className="overflow-x-auto rounded bg-black/40 p-2 text-[10px] text-emerald-100">
                        {appsScriptSnippet}
                      </pre>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between font-bold text-emerald-200">
                        <span>Excel VBA Macro</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(vbaSnippet);
                            setBanner({ type: 'info', text: 'Excel VBA macro copied!' });
                          }}
                          className="inline-flex items-center gap-1 text-amber-300 hover:underline"
                        >
                          <Copy className="h-3 w-3" /> Copy
                        </button>
                      </div>
                      <pre className="overflow-x-auto rounded bg-black/40 p-2 text-[10px] text-emerald-100">
                        {vbaSnippet}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* WhatsApp Banner Preview & Manual Controls */}
            <section className="rounded-2xl border border-emerald-800/70 bg-[#082416] p-5 shadow-xl">
              <h2 className="flex items-center gap-2 text-base font-bold text-white">
                <MessageSquare className="h-4 w-4 text-amber-300" />
                WhatsApp Celebration Banner Preview
              </h2>
              <p className="mt-1 text-xs text-emerald-200/70">
                Exact PNG image generated &amp; sent to Mr. Vinod when Cumulative MT crosses {fmt2(livePreview.targetMt)} MT.
              </p>

              <div className="mt-3 overflow-hidden rounded-xl border border-amber-400/40 bg-[#07381f]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={bannerUrl}
                  alt="Milestone Celebration Banner Preview"
                  className="h-auto w-full object-contain"
                />
              </div>

              <div className="mt-4 space-y-2.5">
                <label className="block">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80">
                    Send / Test Recipient Phone
                  </span>
                  <input
                    type="text"
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    placeholder="+919003874004"
                    className="mt-1 w-full rounded-lg border border-emerald-800 bg-[#061c11] px-3 py-1.5 font-mono text-xs font-bold text-white focus:border-amber-400 focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSendWhatsApp({ previewMt: bannerPreviewMt, markSent: false })}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-400/15 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/25 disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send Test Banner
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleSendWhatsApp({
                        previewMt: livePreview.cumulativeMt,
                        markSent: livePreview.isMilestoneReached,
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send Live MT Now
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleResetAction('reset_lock')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-800 bg-[#061c11] px-3 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-40"
                  >
                    <LockOpen className="h-3.5 w-3.5" />
                    Re-arm Auto Alert
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleResetAction('reset_default')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-800 bg-[#061c11] px-3 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset to 1,988.20
                  </button>
                </div>
              </div>
            </section>

            {/* Activity Log */}
            <section className="rounded-2xl border border-emerald-800/70 bg-[#082416] p-5 shadow-xl">
              <h2 className="text-sm font-bold text-white">Activity &amp; Alert Log</h2>
              <div className="mt-2.5 max-h-48 space-y-2 overflow-y-auto pr-1 text-xs">
                {[...(state.logs || [])].reverse().map((log, i) => (
                  <div
                    key={`${log.at}-${i}`}
                    className="rounded-lg border border-emerald-900/70 bg-[#061c11] px-3 py-2"
                  >
                    <div className="flex items-center justify-between text-[10px] text-emerald-400/80">
                      <span className="uppercase">{log.type}</span>
                      <span>{new Date(log.at).toLocaleTimeString()}</span>
                    </div>
                    <div className="mt-0.5 text-emerald-100">{log.message}</div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
