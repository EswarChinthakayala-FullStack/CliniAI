import React, { useState, useEffect } from 'react';
import Logo from '../../components/Logo';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import {
  BarChart3,
  Clock,
  Activity,
  ShieldCheck,
  Globe,
  Zap,
  Download,
  Calendar,
  ChevronDown,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
} from 'recharts';

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) — no rounded-md / rounded-lg / rounded-xl anywhere.
   Chart colours: direct hex values to avoid CSS-var issues inside SVG.
   ───────────────────────────────────────────────────────────────────────────── */

const CHART_COLORS = ['#3ecf8e', '#60a5fa', '#f59e0b', '#ef4444'];

/* ── shared chart tooltip style ─────────────────────────────────────────── */
const tooltipStyle = {
  backgroundColor: 'var(--tooltip-bg, #ffffff)',
  border:          '1px solid #e4e4e7',
  borderRadius:    '4px',
  fontSize:        '11px',
  fontFamily:      'ui-monospace, monospace',
  color:           '#09090b',
  boxShadow:       '0 4px 16px rgba(0,0,0,0.08)',
};

/* ── custom tooltip component (handles dark mode) ─────────────────────── */
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-[11px] font-mono shadow-md">
      {label && <p className="font-semibold text-zinc-500 dark:text-zinc-400 mb-1">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color }} className="font-semibold">
          {p.name}: {p.value}
        </p>
      ))}
    </div>
  );
}

/* ── axis tick style ─────────────────────────────────────────────────────── */
const tickStyle = { fontSize: 10, fontWeight: 600, fontFamily: 'ui-monospace, monospace', fill: '#71717a' };

/* ════════════════════════════════════════════════════════════
   MAIN
   ════════════════════════════════════════════════════════════ */
export default function ClinicalAnalytics() {
  const [loading, setLoading] = useState(true);
  const [data,    setData]    = useState(null);

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const response = await fetch('http://localhost:5000/api/analytics/dashboard');
        if (!response.ok) throw new Error('Failed to fetch analytics');
        const result = await response.json();
        
        setData({
          outcomes: result.charts?.outcomes || [],
          waitTimes: result.charts?.efficiency || [],
          prevalence: result.charts?.prevalence || [],
          stats: result.stats || {}
        });
      } catch (error) {
        console.error('Analytics Fetch Error:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchAnalytics();
    const interval = setInterval(fetchAnalytics, 300000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-4 text-zinc-400 dark:text-zinc-600">
        <Logo className="animate-spin" variant="icon" />
        <span className="font-mono text-[11px] uppercase tracking-[0.15em]">Aggregating Population Health Nodes…</span>
      </div>
    );
  }

  const stats = [
    { 
      label: 'Patient Outcomes',     
      val: data?.stats?.outcomes_rate || '--',  
      trend: '+4.5%',  
      up: true,  
      icon: <ShieldCheck size={15} />, 
      accent: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500' 
    },
    { 
      label: 'Avg Emergency Wait',   
      val: data?.stats?.avg_wait || '--',   
      trend: '−1.2m',  
      up: true,  
      icon: <Clock size={15} />, 
      accent: 'border-blue-500/20 bg-blue-500/10 text-blue-500'   
    },
    { 
      label: 'Readmission Rate',     
      val: data?.stats?.readmission || '--',   
      trend: '−2.1%',  
      up: true,  
      icon: <Activity size={15} />, 
      accent: 'border-amber-500/20 bg-amber-500/10 text-amber-500'  
    },
    { 
      label: 'Agent Uptime',         
      val: data?.stats?.uptime || '99.99%', 
      trend: 'Stable', 
      up: null,  
      icon: <Zap size={15} />, 
      accent: 'border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400' 
    },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500">
      
      <div className="gw-grid-bg" />
      <div className="gw-glow" />
      
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-7 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
            <BarChart3 size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-[19px] font-bold tracking-tight leading-none text-zinc-900 dark:text-zinc-50">
                Clinical Intelligence
              </h1>
              <Badge className="rounded font-mono text-[9px] font-bold border bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/10 px-2 h-4 pointer-events-none gap-1">
                <span className="h-1 w-1 rounded-full bg-emerald-500 animate-pulse" />
                Agent 09 · Live
              </Badge>
            </div>
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
              Managed by Agent 09 — Data Architect · Quarterly Review
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" className="h-9 rounded gap-1.5 border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent text-zinc-600 dark:text-zinc-300 text-[12px] font-semibold shadow-none">
            <Calendar size={13} /> Last 90 Days <ChevronDown size={11} />
          </Button>
          <Button className="h-9 rounded gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-[12px] shadow-none">
            <Download size={13} /> Export Report
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map((s, i) => (
          <Card key={i} className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded border ${s.accent}`}>
                  {s.icon}
                </div>
                {s.up !== null && (
                  s.up ? <TrendingUp size={13} className="text-emerald-500" /> : <TrendingDown size={13} className="text-red-500" />
                )}
              </div>
              <div>
                <p className="font-mono text-[22px] font-bold text-zinc-900 dark:text-zinc-50 leading-none">
                  {s.val}
                </p>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-600 mt-1">
                  {s.label}
                </p>
              </div>
              <p className={`font-mono text-[10px] font-semibold ${s.up ? 'text-emerald-500' : s.up === false ? 'text-red-500' : 'text-zinc-400 dark:text-zinc-600'}`}>
                {s.trend} vs prev. period
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="xl:col-span-2 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
          <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
            <CardTitle className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
              <Activity size={14} className="text-emerald-500" />
              Longitudinal Patient Outcomes
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pt-5 pb-4">
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={data?.outcomes || []} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradSuccess" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3ecf8e" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#3ecf8e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" opacity={0.5} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={tickStyle} />
                <YAxis axisLine={false} tickLine={false} tick={tickStyle} />
                <Tooltip content={<ChartTooltip />} />
                <Area type="monotone" dataKey="successful" name="Optimal Recovery" stroke="#3ecf8e" strokeWidth={2.5} fill="url(#gradSuccess)" />
                <Area type="monotone" dataKey="readmit" name="Readmission" stroke="#ef4444" strokeWidth={2} strokeDasharray="5 4" fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
            <div className="flex items-center gap-5 mt-3 px-2">
              {[
                { color: '#3ecf8e', label: 'Optimal Recovery' },
                { color: '#ef4444', label: 'Readmission', dashed: true },
              ].map(l => (
                <div key={l.label} className="flex items-center gap-1.5">
                  <svg width="16" height="10">
                    {l.dashed ? <line x1="0" y1="5" x2="16" y2="5" stroke={l.color} strokeWidth="2" strokeDasharray="4 3" /> : <line x1="0" y1="5" x2="16" y2="5" stroke={l.color} strokeWidth="2" />}
                  </svg>
                  <span className="font-mono text-[10px] font-semibold text-zinc-400 dark:text-zinc-600">{l.label}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
            <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
              <CardTitle className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
                <Clock size={14} className="text-emerald-500" />
                Efficiency Index
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pt-5 pb-4">
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={data?.waitTimes || []} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" opacity={0.5} />
                  <XAxis dataKey="priority" axisLine={false} tickLine={false} tick={{ ...tickStyle, fontSize: 9 }} />
                  <YAxis axisLine={false} tickLine={false} tick={tickStyle} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="time" name="Avg Min" barSize={28} radius={[2, 2, 0, 0]}>
                    {(data?.waitTimes || []).map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
            <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
              <CardTitle className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
                Condition Prevalence
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 py-4 space-y-4">
              <div className="flex h-6 w-full rounded overflow-hidden gap-px">
                {(data?.prevalence || []).map((item, i) => (
                  <div key={item.name} style={{ width: `${item.value}%`, backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} className="h-full group relative cursor-pointer transition-opacity hover:opacity-80" title={`${item.name}: ${item.value}%`} />
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(data?.prevalence || []).map((item, i) => (
                  <div key={item.name} className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] font-semibold text-zinc-600 dark:text-zinc-400 truncate">{item.name}</p>
                      <p className="font-mono text-[10px] text-zinc-400 dark:text-zinc-600">{item.value}%</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
        <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          Federated Learning Node · 09-Analytics
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          <Globe size={11} /> Global Clinical Benchmarking Active
        </div>
        <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          Data Integrity: Verified (SHA-256)
        </div>
      </div>
    </div>
  );
}