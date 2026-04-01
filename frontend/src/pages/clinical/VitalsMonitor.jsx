import React, { useState, useEffect, useCallback } from 'react';
import Logo from '../../components/Logo';
import { useParams, Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  ArrowDownRight,
  Zap,
  AlertCircle,
  HeartPulse,
  Wind,
  Thermometer,
  Settings,
  BellOff,
  Maximize2,
  CheckCircle2,
  Database,
  Cpu,
  BrainCircuit,
  Gauge,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) — no rounded-md / rounded-lg / rounded-xl anywhere.
   ───────────────────────────────────────────────────────────────────────────── */

/* ── vital tile config ───────────────────────────────────────────────────── */
const VITALS_CONFIG = [
  { key: 'hr',   label: 'Heart Rate',    unit: 'BPM', icon: <HeartPulse size={15} />, accent: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500' },
  { key: 'spo2', label: 'O₂ Saturation', unit: '%',   icon: <Wind       size={15} />, accent: 'border-blue-500/20   bg-blue-500/10   text-blue-500'     },
  { key: 'resp', label: 'Respiratory',   unit: '/min', icon: <Activity   size={15} />, accent: 'border-violet-500/20 bg-violet-500/10 text-violet-500'   },
  { key: 'temp', label: 'Body Temp',     unit: '°C',  icon: <Thermometer size={15}/>, accent: 'border-amber-500/20  bg-amber-500/10  text-amber-500'    },
];

/* ── Pipeline steps ── */
const PIPELINE_STEPS = [
  { id: 1, label: 'Connecting to Vital Signs Database', icon: Database, delay: 500  },
  { id: 2, label: 'Loading Historical Readings',        icon: Activity, delay: 700  },
  { id: 3, label: 'Agent 03 Anomaly Detection',         icon: Cpu,      delay: 900  },
  { id: 4, label: 'Initialising Real-Time Stream',      icon: Gauge,    delay: 600  },
];

/* ════════════════════════════════════════════════════════════════════════════
   MAIN
════════════════════════════════════════════════════════════════════════════ */
export default function VitalsMonitor() {
  const { id }   = useParams();
  const [isLive,         setIsLive]         = useState(true);
  const [data,           setData]           = useState([]);
  const [alerts,         setAlerts]         = useState([]);
  const [loading,        setLoading]        = useState(true);
  const [step,           setStep]           = useState(0);
  const [monitorData,    setMonitorData]    = useState(null);
  const [aiNarrative,    setAiNarrative]    = useState('');
  const [overallStatus,  setOverallStatus]  = useState('STABLE');
  const [error,          setError]          = useState(null);

  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';

  /* ── Initial load ── */
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setStep(0);

    // Animate pipeline
    const timers = [];
    let elapsed = 0;
    PIPELINE_STEPS.forEach((s, i) => {
      elapsed += s.delay;
      timers.push(setTimeout(() => { if (!cancelled) setStep(i + 1); }, elapsed));
    });

    // Fetch real monitor data
    fetch(`${apiUrl}/api/clinical/live-monitor/${id}`)
      .then(res => res.json())
      .then(result => {
        if (cancelled) return;
        setTimeout(() => {
          if (cancelled) return;
          if (result.error) {
            setError(result.error);
          } else {
            setMonitorData(result);
            setData(result.readings || []);
            setAlerts(result.alerts || []);
            setAiNarrative(result.aiNarrative || '');
            setOverallStatus(result.status || 'STABLE');
          }
          setStep(PIPELINE_STEPS.length + 1);
          setLoading(false);
        }, 400);
      })
      .catch(err => {
        if (!cancelled) { setError(err.message); setLoading(false); }
      });

    return () => { cancelled = true; timers.forEach(clearTimeout); };
  }, [id]);

  /* ── Periodic refresh (every 10s when live) ── */
  useEffect(() => {
    if (!isLive || loading) return;

    const interval = setInterval(() => {
      fetch(`${apiUrl}/api/clinical/live-monitor/${id}`)
        .then(res => res.json())
        .then(result => {
          if (!result.error) {
            setData(result.readings || []);
            setAlerts(result.alerts || []);
            setAiNarrative(result.aiNarrative || '');
            setOverallStatus(result.status || 'STABLE');
          }
        })
        .catch(() => {}); // silent fail on refresh
    }, 10000);

    return () => clearInterval(interval);
  }, [isLive, loading, id]);

  const latest = data[data.length - 1] ?? { hr: '—', spo2: '—', resp: '—', temp: '—', bp_sys: '—', bp_dia: '—' };

  /* ── Determine trend for a vital ── */
  const getTrend = useCallback((key) => {
    if (data.length < 2) return 'stable';
    const last = data[data.length - 1]?.[key];
    const prev = data[data.length - 2]?.[key];
    if (last == null || prev == null || typeof last !== 'number' || typeof prev !== 'number') return 'stable';
    if (last > prev + 1) return 'up';
    if (last < prev - 1) return 'down';
    return 'stable';
  }, [data]);

  /* ── Loading pipeline ── */
  if (loading) {
    return (
      <div className="relative max-w-3xl mx-auto px-4 pt-16 pb-24">
        <div className="gw-grid-bg" />
        <div className="gw-glow" />
        <div className="flex items-center gap-3 mb-10">
          <Link
            to={`/clinical/patient/${id}`}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 hover:border-emerald-500/40 hover:text-emerald-500 hover:bg-emerald-500/5 transition-colors"
          >
            <ArrowLeft size={15} />
          </Link>
          <div>
            <h1 className="text-[19px] font-bold tracking-tight text-zinc-900 dark:text-zinc-50">Real-Time Telemetry</h1>
            <p className="text-[12px] text-zinc-500 dark:text-zinc-400 mt-0.5">Initialising Agent 03 monitoring for ID: {id}</p>
          </div>
        </div>

        <div className="space-y-3">
          {PIPELINE_STEPS.map((s, i) => {
            const Icon = s.icon;
            const done = step > i;
            const active = step === i + 1;
            return (
              <div
                key={s.id}
                className={`flex items-center gap-4 rounded border p-4 transition-all duration-500 ${
                  done ? 'border-emerald-500/30 bg-emerald-500/5'
                    : active ? 'border-emerald-500/50 bg-emerald-500/10 shadow-[0_0_20px_rgba(62,207,142,0.08)]'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 opacity-40'
                }`}
              >
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded border transition-colors ${
                  done ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                       : active ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-400'
                                : 'border-zinc-200 dark:border-zinc-700 text-zinc-400'
                }`}>
                  {done ? <CheckCircle2 size={16} /> : active ? <Logo className="animate-spin" variant="icon" /> : <Icon size={16} />}
                </div>
                <div className="flex-1">
                  <p className={`font-mono text-[12px] font-semibold ${done ? 'text-emerald-600 dark:text-emerald-400' : active ? 'text-zinc-800 dark:text-zinc-100' : 'text-zinc-500'}`}>
                    {s.label}
                  </p>
                  {active && <p className="font-mono text-[10px] text-emerald-500 mt-0.5 animate-pulse">Processing…</p>}
                  {done && <p className="font-mono text-[10px] text-emerald-600/60 mt-0.5">Complete</p>}
                </div>
                {done && <span className="font-mono text-[10px] text-emerald-500">✓</span>}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="relative max-w-6xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500">

      {/* ── decorative backgrounds ── */}
      <div className="gw-grid-bg" />
      <div className="gw-glow" />

      {/* ── Page header ─────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-7 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-3.5">
          <Link
            to={`/clinical/patient/${id}`}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 hover:border-emerald-500/40 hover:text-emerald-500 hover:bg-emerald-500/5 transition-colors"
          >
            <ArrowLeft size={15} />
          </Link>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-[19px] font-bold tracking-tight leading-none text-zinc-900 dark:text-zinc-50">
                Real-Time Telemetry
              </h1>
              {/* live badge */}
              <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded border ${
                overallStatus === 'ALERT' ? 'border-red-500/20 bg-red-500/10' : 'border-emerald-500/20 bg-emerald-500/10'
              }`}>
                <span className={`h-1.5 w-1.5 rounded-full animate-pulse shadow-[0_0_4px] ${
                  overallStatus === 'ALERT' ? 'bg-red-500 shadow-red-500/80' : 'bg-emerald-500 shadow-[rgba(62,207,142,0.8)]'
                }`} />
                <span className={`font-mono text-[9px] font-bold uppercase tracking-widest ${
                  overallStatus === 'ALERT' ? 'text-red-500' : 'text-emerald-500'
                }`}>
                  {overallStatus === 'ALERT' ? 'Alert · Active' : 'Live · Stable'}
                </span>
              </div>
            </div>
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
              Agent 03 · Vital Guardian · ID: {id} · {data.length} readings
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-9 rounded gap-1.5 border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent text-zinc-600 dark:text-zinc-300 text-[11px] font-semibold shadow-none hover:border-emerald-500/40 hover:text-emerald-500 hover:bg-emerald-500/5 transition-colors"
          >
            <BellOff size={13} /> Mute Alarms
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9 rounded border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent text-zinc-500 dark:text-zinc-400 shadow-none hover:border-emerald-500/40 hover:text-emerald-500 hover:bg-emerald-500/5 transition-colors"
          >
            <Settings size={13} />
          </Button>
          {/* pause / resume */}
          <Button
            onClick={() => setIsLive(l => !l)}
            className={`h-9 rounded px-3 gap-1.5 text-[11px] font-semibold shadow-none transition-colors ${
              isLive
                ? 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950'
                : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-300 dark:hover:bg-zinc-600'
            }`}
          >
            {isLive ? 'Pause Stream' : 'Resume Stream'}
          </Button>
        </div>
      </div>

      {/* ── AI Narrative Banner ── */}
      {aiNarrative && (
        <Card className={`rounded border shadow-none overflow-hidden ${
          overallStatus === 'ALERT'
            ? 'border-red-500/20 bg-red-500/5 dark:bg-red-500/[0.04]'
            : 'border-emerald-500/20 bg-emerald-500/5 dark:bg-emerald-500/[0.04]'
        }`}>
          <CardContent className="px-5 py-4 flex items-start gap-3">
            <BrainCircuit size={16} className={overallStatus === 'ALERT' ? 'text-red-500 shrink-0 mt-0.5' : 'text-emerald-500 shrink-0 mt-0.5'} />
            <div>
              <p className={`font-mono text-[10px] font-bold uppercase tracking-wider mb-1 ${
                overallStatus === 'ALERT' ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'
              }`}>Agent 03 Analysis</p>
              <p className="text-[12px] text-zinc-600 dark:text-zinc-300 leading-relaxed">{aiNarrative}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Vital tiles ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {VITALS_CONFIG.map((v, i) => {
          const val = latest[v.key] ?? '—';
          const trend = getTrend(v.key);
          return (
            <Card
              key={i}
              className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none"
            >
              <CardContent className="p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded border ${v.accent}`}>
                    {v.icon}
                  </div>
                  {trend === 'up'
                    ? <ArrowUpRight   size={13} className="text-emerald-500" />
                    : trend === 'down'
                      ? <ArrowDownRight size={13} className="text-red-500" />
                      : <span className="h-0.5 w-3 rounded-full bg-zinc-300 dark:bg-zinc-600" />}
                </div>
                <div>
                  <div className="flex items-baseline gap-1">
                    <span className="font-mono text-[26px] font-bold text-zinc-900 dark:text-zinc-50 leading-none">
                      {val}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400 dark:text-zinc-600">{v.unit}</span>
                  </div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-600 mt-1">
                    {v.label}
                  </p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* ── BP card ── */}
      {(latest.bp_sys || latest.bp_dia) && (
        <div className="grid grid-cols-2 gap-3">
          <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none">
            <CardContent className="p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-600 mb-2">Blood Pressure</p>
              <div className="flex items-baseline gap-1">
                <span className="font-mono text-[22px] font-bold text-zinc-900 dark:text-zinc-50">{latest.bp_sys ?? '—'}/{latest.bp_dia ?? '—'}</span>
                <span className="font-mono text-[11px] text-zinc-400">mmHg</span>
              </div>
            </CardContent>
          </Card>
          {latest.news2 != null && (
            <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none">
              <CardContent className="p-5">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-600 mb-2">NEWS2 Score</p>
                <div className="flex items-baseline gap-1">
                  <span className={`font-mono text-[22px] font-bold ${latest.news2 >= 5 ? 'text-red-500' : latest.news2 >= 3 ? 'text-amber-500' : 'text-emerald-500'}`}>
                    {latest.news2}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-400">/ 20</span>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* ── Waveform + anomaly feed ──────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

        {/* waveform chart */}
        <Card className="xl:col-span-2 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
            <CardTitle className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
              <Zap size={14} className="text-emerald-500" />
              Vital Signs Waveform
              <Badge className="rounded font-mono text-[9px] font-bold border bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 px-1.5 h-4 pointer-events-none">
                DB Stream · {data.length} readings
              </Badge>
            </CardTitle>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded text-zinc-400 dark:text-zinc-600 hover:text-emerald-500 hover:bg-emerald-500/10 transition-colors"
            >
              <Maximize2 size={13} />
            </Button>
          </CardHeader>
          <CardContent className="px-4 pt-5 pb-4">
            {data.length < 2 ? (
              <div className="h-64 flex items-center justify-center text-zinc-400 dark:text-zinc-600">
                <div className="flex flex-col items-center gap-3">
                  <Activity size={22} className="text-emerald-500 animate-pulse" />
                  <p className="font-mono text-[11px] uppercase tracking-widest">
                    {data.length === 0 ? 'No vitals data available' : 'Awaiting more readings…'}
                  </p>
                </div>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={data} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" opacity={0.5} />
                  <XAxis dataKey="time" tick={{ fontSize: 9, fontFamily: 'ui-monospace, monospace', fill: '#71717a' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 9, fontFamily: 'ui-monospace, monospace', fill: '#71717a' }} domain={['dataMin - 5', 'dataMax + 5']} />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      return (
                        <div className="rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-[11px] font-mono shadow-md">
                          <p className="text-zinc-400 dark:text-zinc-600 mb-1">{label}</p>
                          {payload.map((p, i) => (
                            <p key={i} style={{ color: p.stroke }} className="font-semibold">{p.name}: {p.value}</p>
                          ))}
                        </div>
                      );
                    }}
                  />
                  <Line type="monotone" dataKey="hr"   name="Heart Rate" stroke="#3ecf8e" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="spo2" name="SpO₂"       stroke="#60a5fa" strokeWidth={2}   dot={false} isAnimationActive={false} strokeDasharray="5 3" />
                  <Line type="monotone" dataKey="resp" name="Resp Rate"  stroke="#a78bfa" strokeWidth={2}   dot={false} isAnimationActive={false} strokeDasharray="3 3" />
                </LineChart>
              </ResponsiveContainer>
            )}

            {/* chart legend */}
            <div className="flex items-center gap-5 mt-3 px-2">
              {[
                { color: '#3ecf8e', label: 'Heart Rate',  dashed: false },
                { color: '#60a5fa', label: 'SpO₂',        dashed: true  },
                { color: '#a78bfa', label: 'Resp Rate',   dashed: true  },
              ].map(l => (
                <div key={l.label} className="flex items-center gap-1.5">
                  <svg width="16" height="10">
                    {l.dashed
                      ? <line x1="0" y1="5" x2="16" y2="5" stroke={l.color} strokeWidth="2" strokeDasharray="4 3" />
                      : <line x1="0" y1="5" x2="16" y2="5" stroke={l.color} strokeWidth="2" />}
                  </svg>
                  <span className="font-mono text-[10px] font-semibold text-zinc-400 dark:text-zinc-600">{l.label}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* anomaly feed */}
        <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
          <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
            <CardTitle className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
              <AlertCircle size={14} className={alerts.length > 0 ? 'text-red-500 animate-pulse' : 'text-zinc-400 dark:text-zinc-600'} />
              Anomaly Analytics
              {alerts.length > 0 && (
                <Badge className="rounded font-mono text-[9px] font-bold border bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/10 px-1.5 h-4 pointer-events-none">
                  {alerts.length}
                </Badge>
              )}
            </CardTitle>
          </CardHeader>

          <CardContent className="p-4 space-y-2">
            {alerts.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-14 text-zinc-400 dark:text-zinc-600">
                <CheckCircle2 size={24} className="text-emerald-500" />
                <p className="font-mono text-[11px] text-center leading-relaxed">
                  Continuous surveillance active.<br />No anomalies detected.
                </p>
              </div>
            ) : (
              alerts.map(alert => (
                <div
                  key={alert.id}
                  className="relative rounded border border-red-500/20 bg-red-500/5 dark:bg-red-500/[0.04] px-4 py-3 overflow-hidden animate-in slide-in-from-right duration-300"
                >
                  <div className="absolute inset-y-0 left-0 w-[3px] bg-red-500" />
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-[10px] font-bold text-red-500 uppercase tracking-wide">
                      {alert.type}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-600">
                      {alert.time}
                    </span>
                  </div>
                  <p className="text-[12px] text-zinc-700 dark:text-zinc-200 leading-relaxed">{alert.msg}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
        <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          Database: patient_vitals · Polling: 10s
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          Agent 03 · Pulse Synced
        </div>
        <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          Real-Time Clinical Monitor
        </div>
      </div>

    </div>
  );
}