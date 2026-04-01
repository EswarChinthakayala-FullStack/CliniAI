import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import {
  Activity,
  ArrowLeft,
  Zap,
  Target,
  TrendingUp,
  TrendingDown,
  ArrowRight,
  BrainCircuit,
  Info,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  Database,
  Cpu,
  Bot,
  User,
  Send,
  MessageSquare,
  Search,
  BarChart3,
} from 'lucide-react';
import { Input } from '../../components/ui/input';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) — no rounded-md / rounded-lg / rounded-xl anywhere.
   ───────────────────────────────────────────────────────────────────────────── */

const tickStyle = { fontSize: 10, fontWeight: 600, fontFamily: 'ui-monospace, monospace', fill: '#71717a' };

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-[11px] font-mono shadow-md">
      {label && <p className="font-semibold text-zinc-500 dark:text-zinc-400 mb-1">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.fill }} className="font-semibold">{p.value > 0 ? '+' : ''}{p.value}</p>
      ))}
    </div>
  );
}

/* ── impact badge colours ─────────────────────────────────────────────────── */
function impactBadge(impact) {
  if (impact === 'critical') return 'bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/10';
  if (impact === 'high')     return 'bg-amber-500/10 text-amber-500 border-amber-500/20 hover:bg-amber-500/10';
  if (impact === 'medium')   return 'bg-blue-500/10 text-blue-500 border-blue-500/20 hover:bg-blue-500/10';
  return 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700';
}

/* ── Agent pipeline steps ─────────────────────────────────────────────────── */
const PIPELINE_STEPS = [
  { id: 1, label: 'Scanning Patient Records',   icon: Database, delay: 600  },
  { id: 2, label: 'Loading Clinical Context',    icon: Activity, delay: 800  },
  { id: 3, label: 'Agent 04 Processing',         icon: Cpu,      delay: 1200 },
  { id: 4, label: 'Computing Risk Factors',      icon: BarChart3,delay: 1000 },
  { id: 5, label: 'Generating SHAP Attribution', icon: Target,   delay: 600  },
];

/* ════════════════════════════════════════════════════════════════════════════
   MAIN
════════════════════════════════════════════════════════════════════════════ */
export default function RiskScore() {
  const { id } = useParams();
  const [loading,   setLoading]   = useState(true);
  const [riskData,  setRiskData]  = useState(null);
  const [error,     setError]     = useState(null);
  const [step,      setStep]      = useState(0);

  // Chat state
  const [messages,  setMessages]  = useState([]);
  const [message,   setMessage]   = useState('');
  const [thinking,  setThinking]  = useState(false);
  const messagesEndRef = React.useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, thinking]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setStep(0);
    setError(null);
    setRiskData(null);

    // Animate pipeline steps
    const stepTimers = [];
    let elapsed = 0;
    PIPELINE_STEPS.forEach((s, i) => {
      elapsed += s.delay;
      stepTimers.push(setTimeout(() => { if (!cancelled) setStep(i + 1); }, elapsed));
    });

    // Fetch real data
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
    fetch(`${apiUrl}/api/clinical/risk-engine/${id}`)
      .then(res => res.json())
      .then(data => {
        if (cancelled) return;
        // Ensure all steps are shown before displaying
        const remaining = Math.max(0, elapsed + 400 - Date.now());
        setTimeout(() => {
          if (cancelled) return;
          if (data.error) {
            setError(data.error);
          } else {
            setRiskData(data);
            setMessages([
              {
                id: 1,
                role: 'assistant',
                text: `**Risk Analysis Complete.**\nI have analysed the clinical profile for patient ID ${id}. The deterioration risk is estimated at ${data.primaryScore}%. How can I further assist your review?`,
                time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
              }
            ]);
          }
          setStep(PIPELINE_STEPS.length + 1);
          setLoading(false);
        }, 400);
      })
      .catch(err => {
        if (!cancelled) { setError(err.message); setLoading(false); }
      });

    return () => { cancelled = true; stepTimers.forEach(clearTimeout); };
  }, [id]);

  const handleSendChat = async () => {
    if (!message.trim() || !riskData) return;
    const userMsg = message.trim();
    setMessage('');

    setMessages(prev => [...prev, {
      id: Date.now(),
      role: 'user',
      text: userMsg,
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
    }]);

    setThinking(true);
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const res = await fetch(`${apiUrl}/api/clinical/consultations/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg,
          session_id: `risk-${id}`,
          context: `Patient ID: ${id}. Risk Level: ${riskData.level}. Score: ${riskData.primaryScore}%. Target Component: Agent 04 (Risk Engine). Context: ${riskData.symptomText}`
        }),
      });
      const data = await res.json();

      setMessages(prev => [...prev, {
        id: Date.now() + 1,
        role: 'assistant',
        text: data.content || 'Processing your risk query...',
        badges: [
          { label: data.agent || 'Agent 04', cls: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' }
        ],
        time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
      }]);
    } catch (err) {
      setMessages(prev => [...prev, {
        id: Date.now() + 1,
        role: 'assistant',
        text: 'Risk analysis agent is offline. Unable to respond.',
        badges: [{ label: 'Offline', cls: 'bg-red-500/10 text-red-500 border-red-500/20' }],
        time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
      }]);
    } finally {
      setThinking(false);
    }
  };

  /* ── loading pipeline ── */
  if (loading || !riskData) {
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
            <h1 className="text-[19px] font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Predictive Risk Engine
            </h1>
            <p className="text-[12px] text-zinc-500 dark:text-zinc-400 mt-0.5">
              Initialising Agent 04 pipeline for ID: {id}
            </p>
          </div>
        </div>

        {error ? (
          <Card className="rounded border border-red-500/20 bg-red-500/5 shadow-none p-8 text-center">
            <AlertTriangle size={28} className="text-red-500 mx-auto mb-3" />
            <p className="text-[14px] font-semibold text-red-500">{error}</p>
            <Button className="mt-4 h-8 rounded bg-red-500 hover:bg-red-400 text-white text-[11px] font-semibold" onClick={() => window.location.reload()}>Retry</Button>
          </Card>
        ) : (
          <div className="space-y-3">
            {PIPELINE_STEPS.map((s, i) => {
              const Icon = s.icon;
              const done = step > i;
              const active = step === i + 1;
              return (
                <div
                  key={s.id}
                  className={`flex items-center gap-4 rounded border p-4 transition-all duration-500 ${
                    done
                      ? 'border-emerald-500/30 bg-emerald-500/5'
                      : active
                        ? 'border-emerald-500/50 bg-emerald-500/10 shadow-[0_0_20px_rgba(62,207,142,0.08)]'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 opacity-40'
                  }`}
                >
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded border transition-colors ${
                    done ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                         : active ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-400'
                                  : 'border-zinc-200 dark:border-zinc-700 text-zinc-400'
                  }`}>
                    {done ? <CheckCircle2 size={16} /> : active ? <Loader2 size={16} className="animate-spin" /> : <Icon size={16} />}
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
        )}
      </div>
    );
  }

  /* ── Compute chart data ── */
  const chartData = [...(riskData.shapleyFactors || [])]
    .sort((a, b) => b.impact - a.impact)
    .map(f => ({
      name:  f.feature,
      value: f.type === 'increase' ? f.impact : -f.impact,
      fill:  f.type === 'increase' ? '#ef4444' : '#3ecf8e',
    }));

  /* gauge circumference */
  const R   = 88;
  const C   = 2 * Math.PI * R;
  const score = riskData.primaryScore || 0;
  const arc = C - (C * score) / 100;

  /* gauge colour by risk level */
  const gaugeColor = score >= 70 ? '#ef4444' : score >= 40 ? '#f59e0b' : '#3ecf8e';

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
                Predictive Risk Engine
              </h1>
              <Badge className="rounded font-mono text-[9px] font-bold border bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/10 px-2 h-4 pointer-events-none gap-1">
                <span className="h-1 w-1 rounded-full bg-red-500 animate-pulse" />
                Agent 04 · Active
              </Badge>
            </div>
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
              SHAP-based Feature Attribution for ID: {id}
            </p>
            {riskData.symptomText && (
              <p className="text-[12px] mt-1 text-emerald-500 font-medium italic">
                Chief Complaint: "{riskData.symptomText}"
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-400 dark:text-zinc-600">
          <Activity size={11} className="text-emerald-500" />
          Last calculated: {riskData.lastUpdated}
        </div>
      </div>

      {/* ── AI Narrative Banner ──────────────────────────────────────────── */}
      {riskData.aiNarrative && (
        <Card className="rounded border border-emerald-500/20 bg-emerald-500/5 dark:bg-emerald-500/[0.04] shadow-none overflow-hidden">
          <CardContent className="px-5 py-4 flex items-start gap-3">
            <BrainCircuit size={16} className="text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1">AI Narrative — Agent 04</p>
              <p className="text-[12px] text-zinc-600 dark:text-zinc-300 leading-relaxed">{riskData.aiNarrative}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Risk score + SHAP chart ──────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">

        {/* ── Gauge card ── */}
        <Card className="xl:col-span-1 rounded border border-red-500/20 bg-red-500/5 dark:bg-red-500/[0.04] shadow-none overflow-hidden flex flex-col items-center justify-center p-6 relative">
          {/* level strip */}
          <div className="absolute top-0 inset-x-0 h-[3px]" style={{ backgroundColor: gaugeColor }} />

          <Badge className={`rounded font-mono text-[10px] font-bold border px-2 h-5 pointer-events-none mb-5 ${
            score >= 70 ? 'bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/10'
              : score >= 40 ? 'bg-amber-500/10 text-amber-500 border-amber-500/20 hover:bg-amber-500/10'
                : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/10'
          }`}>
            {riskData.level}
          </Badge>

          {/* SVG gauge */}
          <div className="relative w-44 h-44 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 196 196">
              {/* track */}
              <circle cx="98" cy="98" r={R} stroke="#e4e4e7" strokeWidth="10" fill="transparent" />
              {/* progress */}
              <circle
                cx="98" cy="98" r={R}
                stroke={gaugeColor}
                strokeWidth="10"
                fill="transparent"
                strokeDasharray={C}
                strokeDashoffset={arc}
                strokeLinecap="round"
                style={{ filter: `drop-shadow(0 0 8px ${gaugeColor}80)`, transition: 'stroke-dashoffset 1s ease-out' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-[28px] font-bold text-zinc-900 dark:text-zinc-50 leading-none">
                {score}%
              </span>
              <span className="font-mono text-[9px] font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-600 mt-1">
                Risk Score
              </span>
            </div>
          </div>

          <div className="mt-5 text-center space-y-1.5">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-zinc-700 dark:text-zinc-300">
              {riskData.riskType}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Agent 04 computed risk from {(riskData.shapleyFactors || []).length} clinical features.
            </p>
          </div>

          {/* Sub-scores */}
          {(riskData.readmission_risk || riskData.complication_risk) && (
            <div className="mt-4 w-full space-y-2 pt-3 border-t border-red-500/10">
              {riskData.readmission_risk != null && (
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-zinc-500">Readmission Risk</span>
                  <span className="font-bold text-zinc-700 dark:text-zinc-300">{riskData.readmission_risk}%</span>
                </div>
              )}
              {riskData.complication_risk != null && (
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-zinc-500">Complication Risk</span>
                  <span className="font-bold text-zinc-700 dark:text-zinc-300">{riskData.complication_risk}%</span>
                </div>
              )}
            </div>
          )}
        </Card>

        {/* ── SHAP chart ── */}
        <Card className="xl:col-span-3 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
          <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
                <Target size={14} className="text-emerald-500" />
                Feature Attribution (SHAP Explainer)
              </CardTitle>
              <Info size={13} className="text-zinc-400 dark:text-zinc-600 cursor-pointer hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors" />
            </div>
            <CardDescription className="font-mono text-[10px] uppercase tracking-wide text-zinc-400 dark:text-zinc-500 mt-1">
              Quantitative impact of individual biometric features on risk prediction
            </CardDescription>
          </CardHeader>

          <CardContent className="px-4 pt-5 pb-4">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={Math.max(180, chartData.length * 44)}>
                <BarChart data={chartData} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal vertical={false} stroke="#e4e4e7" opacity={0.5} />
                  <XAxis type="number" axisLine={false} tickLine={false} tick={tickStyle} />
                  <YAxis
                    dataKey="name"
                    type="category"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 10, fontWeight: 600, fontFamily: 'ui-monospace, monospace', fill: '#71717a' }}
                    width={180}
                  />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(0,0,0,0.03)' }} />
                  <Bar dataKey="value" barSize={16} radius={[0, 2, 2, 0]}>
                    {chartData.map((entry, i) => (
                      <Cell key={i} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-zinc-400">
                <Target size={20} className="mb-2" />
                <p className="font-mono text-[11px]">No SHAP features returned by Agent 04</p>
              </div>
            )}
          </CardContent>

          <CardFooter className="px-5 py-3 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5 font-mono text-[10px] font-semibold text-red-500">
                <TrendingUp size={10} /> Increases Risk
              </span>
              <span className="flex items-center gap-1.5 font-mono text-[10px] font-semibold text-emerald-500">
                <TrendingDown size={10} /> Protective Factor
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 rounded gap-1 text-[11px] font-semibold font-mono text-zinc-400 dark:text-zinc-600 hover:text-emerald-500 hover:bg-emerald-500/10 transition-colors"
            >
              Explainer PDF <ArrowRight size={10} />
            </Button>
          </CardFooter>
        </Card>
      </div>

      {/* ── Interventions ───────────────────────────────────────────────── */}
      <section>
        <div className="flex items-center gap-2 mb-5">
          <Zap size={14} className="text-emerald-500" />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-500">
            Neural Intervention Roadmaps
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(riskData.interventions || []).map((task, i) => (
            <Card
              key={i}
              className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden transition-all duration-150 hover:border-emerald-500/30 hover:shadow-[0_0_0_1px_rgba(62,207,142,0.08),0_4px_16px_rgba(0,0,0,0.06)] dark:hover:shadow-[0_0_0_1px_rgba(62,207,142,0.08),0_4px_16px_rgba(0,0,0,0.4)] cursor-pointer group"
            >
              <CardHeader className="px-5 pt-5 pb-3 space-y-2">
                <div className="flex items-center justify-between">
                  <Badge className={`rounded font-mono text-[10px] font-bold border px-2 h-5 pointer-events-none uppercase tracking-wide ${impactBadge(task.impact)}`}>
                    {task.impact} Impact
                  </Badge>
                  <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-600">
                    ID: {task.id}
                  </span>
                </div>
                <CardTitle className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug">
                  {task.title}
                </CardTitle>
              </CardHeader>

              <CardContent className="px-5 pb-4">
                <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  {task.desc}
                </p>
              </CardContent>

              <CardFooter className="px-5 py-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-mono text-[10px] text-zinc-400 dark:text-zinc-600">
                  <span>Difficulty:</span>
                  <span className="font-semibold text-zinc-600 dark:text-zinc-300">{task.difficulty}</span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 rounded text-zinc-400 dark:text-zinc-600 opacity-0 group-hover:opacity-100 hover:bg-emerald-500/10 hover:text-emerald-500 transition-all"
                >
                  <ArrowRight size={13} />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      </section>

      {/* ── AI Risk Chat ────────────────────────────────────────────────── */}
      <section>
        <div className="flex flex-col rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden mt-8">
          <CardHeader className="flex flex-row items-center justify-between px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/20 shrink-0">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
                <MessageSquare size={14} />
              </div>
              <div>
                <CardTitle className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-50 leading-none">
                  Agent 04 Consultation
                </CardTitle>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="font-mono text-[10px] font-bold text-emerald-500 uppercase">Live Analysis</span>
                </div>
              </div>
            </div>
          </CardHeader>
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 max-h-[350px] bg-zinc-50/20 dark:bg-zinc-900/10 custom-scroll-container">
            {messages.map(msg => {
              const isUser = msg.role === 'user';
              return (
                <div key={msg.id} className={`flex items-end gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'} w-full`}>
                  <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded border ${isUser ? 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400' : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500'}`}>
                    {isUser ? <User size={14} /> : <Bot size={14} />}
                  </div>
                  <div className={`flex flex-col gap-1.5 max-w-[85%] min-w-0 ${isUser ? 'items-end' : 'items-start'}`}>
                    <div className={`px-4 py-3 rounded text-[13px] leading-relaxed whitespace-pre-line ${isUser ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium shadow-sm' : 'border border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'}`}>
                      {msg.text.split(/(\*\*[^*]+\*\*)/g).map((p, i) => p.startsWith('**') && p.endsWith('**') ? <strong key={i} className="font-semibold">{p.slice(2, -2)}</strong> : <span key={i}>{p}</span>)}
                    </div>
                    {msg.badges && (
                      <div className="flex flex-wrap gap-1.5">
                        {msg.badges.map((b, i) => (
                          <Badge key={i} className={`rounded font-mono text-[9px] font-bold border px-2 h-5 pointer-events-none ${b.cls}`}>{b.label}</Badge>
                        ))}
                      </div>
                    )}
                    <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-600 px-0.5">{msg.time}</span>
                  </div>
                </div>
              );
            })}
            {thinking && (
              <div className="flex items-end gap-3 w-full">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
                  <Loader2 size={14} className="animate-spin" />
                </div>
                <div className="px-4 py-3 rounded border border-dashed border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                  <p className="text-[11px] font-mono text-zinc-400 dark:text-zinc-600 animate-pulse uppercase tracking-widest">Agent 04 thinking…</p>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
          <div className="shrink-0 px-4 py-3 border-t border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex items-center gap-2">
            <Input
              value={message}
              onChange={e => setMessage(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleSendChat()}
              placeholder="Ask Agent 04 about these risk factors..."
              disabled={thinking}
              className="h-10 rounded border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-[13px] font-medium placeholder:text-zinc-400 focus-visible:ring-emerald-500/30 focus-visible:border-emerald-500/50 shadow-none flex-1"
            />
            <Button
              onClick={handleSendChat}
              disabled={!message.trim() || thinking}
              size="icon"
              className="h-10 w-10 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shadow-none disabled:opacity-40 transition-colors"
            >
              <Send size={15} />
            </Button>
          </div>
        </div>
      </section>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-6 mt-4 border-t border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          <BrainCircuit size={11} />
          Model: Ensemble XGBoost v4.2
        </div>
        <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          Federated Clinical Prediction Layer · Active
        </div>
      </div>

    </div>
  );
}