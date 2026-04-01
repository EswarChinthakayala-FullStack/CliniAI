import React from 'react';
import Logo from '../../components/Logo';
import { useNavigate, Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Search,
  Stethoscope,
  Users,
} from 'lucide-react';

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) — no rounded-md / rounded-lg / rounded-xl anywhere.
   ───────────────────────────────────────────────────────────────────────────── */

/* ── triage item type config ─────────────────────────────────────────────── */
const TRIAGE_TYPE = {
  alert:   { bar: 'bg-red-500',    bg: 'bg-red-500/8 dark:bg-red-500/[0.06]',     border: 'border-zinc-100 dark:border-zinc-800' },
  info:    { bar: 'bg-emerald-500',bg: 'bg-emerald-500/8 dark:bg-emerald-500/[0.05]', border: 'border-zinc-100 dark:border-zinc-800' },
  success: { bar: 'bg-blue-500',   bg: 'bg-blue-500/8 dark:bg-blue-500/[0.05]',   border: 'border-zinc-100 dark:border-zinc-800' },
};

/* ── vitals badge colour helper ─────────────────────────────────────────── */
function vitalsBadge(color) {
  const map = {
    emerald: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/10',
    red:     'bg-red-500/10     text-red-500     border-red-500/20     hover:bg-red-500/10',
    amber:   'bg-amber-500/10   text-amber-500   border-amber-500/20   hover:bg-amber-500/10',
    blue:    'bg-blue-500/10    text-blue-500    border-blue-500/20    hover:bg-blue-500/10',
  };
  return map[color] ?? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100';
}

/* ════════════════════════════════════════════════════════════
   MAIN
════════════════════════════════════════════════════════════ */
export default function ClinicalDashboard() {
  const [data,    setData]    = React.useState(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetch('http://localhost:5000/api/clinical/dashboard')
      .then(r => r.json())
      .then(json => { setData(json); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  /* ── loading ── */
  if (loading) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-zinc-400 dark:text-zinc-600">
        <Logo className="animate-spin" variant="icon" />
        <span className="font-mono text-[11px] uppercase tracking-[0.15em]">Initialising Clinical Station…</span>
      </div>
    );
  }

  const admissions = data?.admissions  || [];
  const stats      = data?.stats       || [];
  const triageFeed = data?.triage_feed || [];

  return (
    <div className="max-w-6xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500">
       
      <div className="gw-grid-bg" />
      <div className="gw-glow" />
      {/* ── Page header ─────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-7 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
            <Stethoscope size={18} />
          </div>
          <div>
            <h1 className="text-[19px] font-bold tracking-tight leading-none mb-1 text-zinc-900 dark:text-zinc-50">
              Clinical Station
            </h1>
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
              Attending: Dr. Michael Chen — Gen. Surgical
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* search */}
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-600 pointer-events-none" />
            <Input
              placeholder="Find patient or record…"
              className="h-9 w-56 rounded border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 pl-8 text-[12px] font-medium placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus-visible:ring-emerald-500/30 focus-visible:border-emerald-500/50 shadow-none"
            />
          </div>
          <Button
            asChild
            className="h-9 rounded gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-[12px] shadow-none transition-colors"
          >
            <Link to="/clinical/patients?admission=true">
                <Plus size={14} />
                New Admission
            </Link>
          </Button>
        </div>
      </div>

      {/* ── KPI cards ───────────────────────────────────────────────────── */}
      {stats.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {stats.map((stat, i) => {
            const accent = {
              emerald: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500',
              red:     'border-red-500/20     bg-red-500/10     text-red-500',
              amber:   'border-amber-500/20   bg-amber-500/10   text-amber-500',
              blue:    'border-blue-500/20    bg-blue-500/10    text-blue-500',
            }[stat.color] ?? 'border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-500';

            const trendColor = {
              emerald: 'text-emerald-500',
              red:     'text-red-500',
              amber:   'text-amber-500',
              blue:    'text-blue-500',
            }[stat.color] ?? 'text-zinc-400 dark:text-zinc-600';

            return (
              <Card
                key={i}
                className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none"
              >
                <CardContent className="p-5 space-y-3">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-500">
                    {stat.label}
                  </p>
                  <p className="font-mono text-[22px] font-bold text-zinc-900 dark:text-zinc-50 leading-none">
                    {stat.value}
                  </p>
                  <p className={`font-mono text-[10px] font-semibold ${trendColor}`}>
                    {stat.trend}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* ── Main grid ───────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

        {/* ── Active admissions table ── */}
        <Card className="xl:col-span-2 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
            <CardTitle className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
              <Activity size={14} className="text-emerald-500" />
              Active Admissions
            </CardTitle>
            <Badge className="rounded font-mono text-[10px] font-bold border bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/10 px-2 h-5 pointer-events-none">
              {admissions.length} Active
            </Badge>
          </CardHeader>

          <CardContent className="p-0">
            {admissions.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-14 text-zinc-400 dark:text-zinc-600">
                <Users size={24} />
                <p className="font-mono text-[12px]">No active admissions.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
                      {['Patient', 'Bed', 'Vitals', 'AI Observation', ''].map((h, i) => (
                        <th
                          key={i}
                          className={`
                            px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.07em]
                            text-zinc-400 dark:text-zinc-500 whitespace-nowrap
                            ${i === 4 ? 'text-right' : ''}
                          `}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {admissions.map((patient, i) => (
                      <tr
                        key={i}
                        className="group transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer"
                      >
                        <td className="px-5 py-3.5 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50 whitespace-nowrap">
                          {patient.name}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-[12px] text-zinc-500 dark:text-zinc-400">
                          {patient.bed}
                        </td>
                        <td className="px-5 py-3.5">
                          <Badge className={`rounded font-mono text-[10px] font-bold border px-2 h-5 pointer-events-none uppercase tracking-wide ${vitalsBadge(patient.color)}`}>
                            {patient.status}
                          </Badge>
                        </td>
                        <td className="px-5 py-3.5 text-[12px] text-zinc-500 dark:text-zinc-400 font-medium max-w-[180px] truncate italic">
                          {patient.observation}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 rounded px-2.5 text-[11px] font-semibold font-mono text-zinc-400 dark:text-zinc-600 hover:text-emerald-500 hover:bg-emerald-500/10 opacity-0 group-hover:opacity-100 transition-all"
                          >
                            Select
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ── Neural triage feed ── */}
        <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
          <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
            <CardTitle className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
              <BrainCircuit size={14} className="text-emerald-500 animate-pulse" />
              Neural Triage
            </CardTitle>
            <p className="text-[12px] text-zinc-500 dark:text-zinc-400 mt-1">
              MediAgent fleet providing real-time clinical decision support.
            </p>
          </CardHeader>

          <CardContent className="p-4 space-y-2">
            {triageFeed.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-10 text-zinc-400 dark:text-zinc-600">
                <CheckCircle2 size={22} className="text-emerald-500" />
                <p className="font-mono text-[12px]">No active triage items.</p>
              </div>
            ) : (
              triageFeed.map((item, i) => {
                const t = TRIAGE_TYPE[item.type] ?? TRIAGE_TYPE.info;
                return (
                  <div
                    key={i}
                    className={`relative flex gap-3 rounded border ${t.border} ${t.bg} px-4 py-3 overflow-hidden`}
                  >
                    {/* left accent bar */}
                    <div className={`absolute inset-y-0 left-0 w-[3px] ${t.bar}`} />
                    <div className="pl-1 flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <p className="text-[12px] font-semibold text-zinc-800 dark:text-zinc-200 leading-snug">
                          {item.title}
                        </p>
                        <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-600 shrink-0">
                          {item.time}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                );
              })
            )}

            <Button
              variant="outline"
              className="w-full h-9 rounded mt-2 border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent text-zinc-500 dark:text-zinc-400 text-[12px] font-semibold shadow-none hover:border-emerald-500/40 hover:text-emerald-500 hover:bg-emerald-500/5 transition-colors"
            >
              Open System Logs
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
        <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          EHR Integrated
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_4px_rgba(62,207,142,0.8)]" />
          Keycloak SSO · Secure Session
        </div>
        <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          Federated Learning Active
        </div>
      </div>

    </div>
  );
}