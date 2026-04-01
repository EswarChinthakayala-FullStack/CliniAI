import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Slider } from '../../components/ui/slider';
import { useAuth } from '../../context/AuthContext';
import { useEventBus } from '../../hooks/useEventBus';
import Logo from '../../components/Logo';
import {
  Stethoscope, FileText, BarChart2, Pill, Brain, Calendar,
  Bell, CheckCircle2, Circle, Loader2, AlertTriangle, ArrowRight,
  ChevronRight, Activity, MessageSquare, Clock, User, Zap,
  ShieldCheck, FlaskConical, Search
} from 'lucide-react';

/* ═══════════════════════════════════════════════════════════
   DIAGNOSTIC SWARM — Supabase theme, dark/light, Lucide icons
   Rules: only `rounded`, Tailwind + CSS vars, no hardcoded hex
═══════════════════════════════════════════════════════════ */

const BASE_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';

/* ── Pipeline definition ── */
const PIPELINE = [
  { id: '01', name: 'Symptom Triage',   role: 'Urgency Classification & ICD-10',     stream: 'triage_result',       Icon: Stethoscope,  color: 'text-primary',    bg: 'bg-primary/10',    border: 'border-primary/25'  },
  { id: '06', name: 'Smart EHR',        role: 'Patient History Sync',                 stream: 'ehr_updated',         Icon: FileText,     color: 'text-blue-500',   bg: 'bg-blue-500/10',   border: 'border-blue-500/25' },
  { id: '04', name: 'Risk Predictor',   role: 'Deterioration & Readmission Risk',     stream: 'risk_score_updated',  Icon: BarChart2,    color: 'text-amber-500',  bg: 'bg-amber-500/10',  border: 'border-amber-500/25'},
  { id: '07', name: 'Meds Manager',     role: 'DDI Screening & Allergy Check',        stream: 'medication_ready',    Icon: Pill,         color: 'text-pink-500',   bg: 'bg-pink-500/10',   border: 'border-pink-500/25' },
  { id: '05', name: 'Decision Support', role: 'NICE Guideline Differential Diagnosis',stream: 'decision_ready',      Icon: Brain,        color: 'text-violet-500', bg: 'bg-violet-500/10', border: 'border-violet-500/25'},
  { id: '02', name: 'Appointment AI',   role: 'Optimal Slot & Queue Allocation',      stream: 'appointment_scheduled',Icon: Calendar,    color: 'text-teal-500',   bg: 'bg-teal-500/10',   border: 'border-teal-500/25' },
  { id: '10', name: 'Alert Dispatch',   role: 'Emergency Push Notification',          stream: 'emergency_alert',     Icon: Bell,         color: 'text-red-500',    bg: 'bg-red-500/10',    border: 'border-red-500/25'  },
];

const URGENCY = {
  1: { label: 'EMERGENCY', cls: 'text-red-600 dark:text-red-400',    pill: 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400',    bar: 'bg-red-500',    wait: '< 15 min' },
  2: { label: 'URGENT',    cls: 'text-orange-600 dark:text-orange-400', pill: 'bg-orange-500/10 border-orange-500/30 text-orange-600 dark:text-orange-400', bar: 'bg-orange-500', wait: '< 60 min' },
  3: { label: 'ROUTINE',   cls: 'text-amber-600 dark:text-amber-400', pill: 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400', bar: 'bg-amber-500',  wait: '< 24 hrs' },
  4: { label: 'MILD',      cls: 'text-primary',                       pill: 'bg-primary/10 border-primary/30 text-primary',                       bar: 'bg-primary',    wait: '72 hrs'   },
  5: { label: 'SELF-CARE', cls: 'text-blue-600 dark:text-blue-400',   pill: 'bg-blue-500/10 border-blue-500/30 text-blue-600 dark:text-blue-400', bar: 'bg-blue-500',   wait: 'Monitor'  },
};

const initialStatuses = () => PIPELINE.reduce((a, p) => ({ ...a, [p.id]: 'pending' }), {});

/* ── Small shared components ── */
const Badge = ({ children, className = '' }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold font-mono uppercase tracking-wider ${className}`}>
    {children}
  </span>
);

const SLabel = ({ children }) => (
  <p className="text-[10px] font-black font-mono uppercase tracking-[0.15em] text-muted-foreground/50 m-0">{children}</p>
);

const RiskBar = ({ label, value, barCls }) => (
  <div className="flex flex-col gap-1">
    <div className="flex justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-bold font-mono text-foreground">{Math.round(value * 100)}%</span>
    </div>
    <div className="h-1.5 w-full bg-border rounded overflow-hidden">
      <div className={`h-full rounded transition-all duration-700 ${barCls}`} style={{ width: `${Math.round(value * 100)}%` }}/>
    </div>
  </div>
);

/* ═══════════════════════════════════════════════════════════
   PHASE 1 — INPUT FORM
═══════════════════════════════════════════════════════════ */
const InputForm = ({ onSubmit }) => {
  const [symptoms,   setSymptoms]   = useState('');
  const [duration,   setDuration]   = useState([1]);
  const [severity,   setSeverity]   = useState([5]);
  const [conditions, setConditions] = useState('');
  const [meds,       setMeds]       = useState('');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

      {/* Left — form */}
      <div className="lg:col-span-2 flex flex-col gap-5">
        <div className="rounded border border-border bg-card p-6 flex flex-col gap-6">

          {/* Symptom textarea */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Activity size={14} className="text-primary"/>
              Describe Your Symptoms
            </label>
            <textarea
              value={symptoms}
              onChange={e => setSymptoms(e.target.value)}
              rows={5}
              placeholder="E.g. Severe chest pain radiating to my left arm for 2 hours, with shortness of breath and sweating..."
              className="w-full p-4 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/35 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all resize-none leading-relaxed"
            />
            <p className="text-[11px] text-muted-foreground/50 m-0">Be specific — location, onset, character, duration, aggravating/relieving factors.</p>
          </div>

          {/* Sliders */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                  <Clock size={12} className="text-primary"/> Onset Duration
                </label>
                <Badge className="text-primary bg-primary/8 border-primary/20">
                  {duration[0]} {duration[0] === 1 ? 'day' : 'days'}
                </Badge>
              </div>
              <Slider value={duration} onValueChange={setDuration} min={1} max={30} step={1}/>
              <div className="flex justify-between text-[9px] font-mono text-muted-foreground/35 uppercase tracking-wider">
                <span>Acute</span><span>Sub-acute</span><span>Chronic</span>
              </div>
            </div>
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                  <Zap size={12} className="text-primary"/> Severity
                </label>
                <Badge className={severity[0] >= 8 ? 'text-red-500 bg-red-500/8 border-red-500/20' : severity[0] >= 5 ? 'text-amber-500 bg-amber-500/8 border-amber-500/20' : 'text-primary bg-primary/8 border-primary/20'}>
                  {severity[0]} / 10
                </Badge>
              </div>
              <Slider value={severity} onValueChange={setSeverity} min={1} max={10} step={1}/>
              <div className="flex justify-between text-[9px] font-mono text-muted-foreground/35 uppercase tracking-wider">
                <span>Mild</span><span>Moderate</span><span>Severe</span>
              </div>
            </div>
          </div>

          {/* Optional fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground/60 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck size={11} className="text-primary"/> Known Conditions
                <span className="text-muted-foreground/35 font-normal normal-case tracking-normal">(comma-separated)</span>
              </label>
              <input value={conditions} onChange={e => setConditions(e.target.value)}
                placeholder="e.g. Diabetes, Hypertension"
                className="h-10 px-3 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/35 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all"/>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground/60 uppercase tracking-wider flex items-center gap-1.5">
                <Pill size={11} className="text-primary"/> Current Medications
                <span className="text-muted-foreground/35 font-normal normal-case tracking-normal">(comma-separated)</span>
              </label>
              <input value={meds} onChange={e => setMeds(e.target.value)}
                placeholder="e.g. Metformin, Aspirin"
                className="h-10 px-3 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/35 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all"/>
            </div>
          </div>
        </div>

        {/* Actions row */}
        <div className="flex items-center justify-between gap-4">
          <p className="text-[10px] text-muted-foreground/40 font-mono max-w-xs leading-relaxed">
            Processed by 7 specialised AI agents in sequence. Not a substitute for professional diagnosis.
          </p>
          <button
            disabled={!symptoms.trim()}
            onClick={() => onSubmit({ symptoms, duration, severity, conditions, meds })}
            className={[
              'flex items-center gap-2 px-8 h-11 rounded border text-sm font-semibold transition-all duration-200',
              symptoms.trim()
                ? 'bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:shadow-[0_0_0_3px_hsl(var(--primary)/0.2)] cursor-pointer'
                : 'bg-muted text-muted-foreground border-border cursor-not-allowed opacity-40',
            ].join(' ')}
          >
            Start Diagnostic Pipeline
            <ArrowRight size={14}/>
          </button>
        </div>
      </div>

      {/* Right — pipeline preview */}
      <div className="flex flex-col gap-4">
        <div className="rounded border border-border bg-card p-5 flex flex-col gap-4">
          <SLabel>7-Agent Pipeline</SLabel>
          <div className="flex flex-col gap-0">
            {PIPELINE.map((a, i) => (
              <div key={a.id} className="flex gap-3">
                <div className="flex flex-col items-center shrink-0">
                  <div className={`w-7 h-7 rounded border flex items-center justify-center ${a.bg} ${a.border}`}>
                    <a.Icon size={13} className={a.color}/>
                  </div>
                  {i < PIPELINE.length - 1 && (
                    <div className="w-px flex-1 bg-border my-1" style={{ minHeight: 12 }}/>
                  )}
                </div>
                <div className="pb-3">
                  <p className="text-[11px] font-semibold text-foreground m-0 leading-tight">{a.name}</p>
                  <p className="text-[10px] text-muted-foreground/50 m-0">{a.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Emergency note */}
        <div className="rounded border border-red-500/20 bg-red-500/5 p-4 flex gap-3">
          <AlertTriangle size={14} className="text-red-500 shrink-0 mt-0.5"/>
          <div>
            <p className="text-xs font-semibold text-red-500 m-0 mb-1">Emergency?</p>
            <p className="text-[10px] text-muted-foreground/60 m-0 leading-relaxed">
              For chest pain, stroke, or breathing difficulty — call emergency services immediately. Do not wait for this tool.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════
   AGENT NODE — single row in the pipeline chain
═══════════════════════════════════════════════════════════ */
const AgentNode = ({ agent, status, data, logs, isLast }) => {
  const { Icon } = agent;
  const isDone    = status === 'complete';
  const isActive  = status === 'active';
  const isPending = status === 'pending';

  /* Snippet line under done node */
  const snippet = (() => {
    if (!isDone || !data) return null;
    if (agent.id === '01') return `Tier ${data.urgency_tier} · ${data.urgency_label} · ICD-10: ${data.icd10_hints?.[0]?.code ?? '–'}`;
    if (agent.id === '06') return 'EHR synchronised — triage event committed to patient record.';
    if (agent.id === '04') return `Risk: ${data.risk_tier ?? 'Low'} · Deterioration ${Math.round((data.deterioration_risk ?? 0) * 100)}% · Readmission ${Math.round((data.readmission_risk ?? 0) * 100)}%`;
    if (agent.id === '07') return `Drug alerts: ${data?.medication_report?.drug_alerts?.length ?? 0}`;
    if (agent.id === '05') return `${data?.differential_diagnoses?.length ?? 0} differentials · ${data?.recommended_investigations?.length ?? 0} investigations`;
    if (agent.id === '02') {
      const s = data?.current_queue?.[0]; if (!s) return 'Scheduling initiated.';
      const d = new Date(s.slot); return `${s.doctor_name} · ${isNaN(d) ? s.slot : d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
    }
    if (agent.id === '10') return data?.bypassed ? 'Emergency protocol bypassed — patient stable.' : '🚨 Alert dispatched to on-duty doctor.';
    return null;
  })();

  return (
    <div className="flex gap-4">
      {/* Left column: icon + vertical connector */}
      <div className="flex flex-col items-center shrink-0" style={{ width: 44 }}>
        <div className={[
          'w-11 h-11 rounded border-2 flex items-center justify-center transition-all duration-500 relative',
          isDone   ? `${agent.bg} ${agent.border} ${agent.color}` :
          isActive ? `${agent.bg} ${agent.border} ${agent.color}` :
                     'bg-muted/30 border-border text-muted-foreground/30',
        ].join(' ')}
          style={isActive ? { animation: 'agent-pulse 1.8s ease-in-out infinite' } : undefined}
        >
          {isDone ? (
            <CheckCircle2 size={16} className={agent.color}/>
          ) : isActive ? (
            <Loader2 className="animate-spin" variant="icon" />
          ) : (
            <Icon size={14}/>
          )}

          {/* Glow ring when active */}
          {isActive && (
            <span className={`absolute inset-0 rounded border ${agent.border} opacity-60`}
              style={{ animation: 'ring-pulse 1.8s ease-in-out infinite' }}/>
          )}
        </div>

        {/* Connector line */}
        {!isLast && (
          <div className="w-px flex-1 mt-1 bg-border overflow-hidden rounded-full relative" style={{ minHeight: 28 }}>
            <div className={`absolute top-0 left-0 w-full rounded-full transition-all duration-700 ${isDone ? agent.bg.replace('/10', '') : ''}`}
              style={{ height: isDone ? '100%' : '0%', background: isDone ? `hsl(var(--primary))` : 'transparent' }}
            />
          </div>
        )}
      </div>

      {/* Right column: text + log box */}
      <div className={`flex-1 min-w-0 pb-6 transition-opacity duration-400 ${isPending ? 'opacity-25' : 'opacity-100'}`}>

        {/* Name + badges */}
        <div className="flex items-center gap-2 flex-wrap pt-2.5 mb-1">
          <span className={`text-sm font-bold ${isPending ? 'text-muted-foreground' : 'text-foreground'}`}>
            {agent.name}
          </span>
          <span className="text-[10px] font-mono text-muted-foreground/40">· {agent.id}</span>
          {isActive && <Badge className={`${agent.color.replace('text-', 'text-')} ${agent.bg} ${agent.border}`} style={{ animation: 'blink-badge 1.2s ease-in-out infinite' }}>Processing…</Badge>}
          {isDone   && <Badge className={`${agent.color} ${agent.bg} ${agent.border}`}><CheckCircle2 size={9}/> Done</Badge>}
          {isPending && <Badge className="text-muted-foreground/40 bg-muted/30 border-border/40">Waiting</Badge>}
        </div>

        {/* Role */}
        <p className="text-xs text-muted-foreground/60 m-0 mb-2">{agent.role}</p>

        {/* Active shimmer */}
        {isActive && (
          <div className={`h-5 rounded ${agent.bg} border ${agent.border} mb-2`}
            style={{ animation: 'shimmer 1.5s linear infinite', backgroundSize: '200% 100%' }}/>
        )}

        {/* Log lines while active */}
        {isActive && logs.length > 0 && (
          <div className="rounded border border-border bg-background/60 p-2.5 flex flex-col gap-1 font-mono mb-2">
            {logs.map((l, i) => (
              <div key={i} className="flex items-start gap-2 text-[11px]">
                <span className={`shrink-0 mt-px ${agent.color} opacity-60`}>›</span>
                <span className="text-muted-foreground/70 leading-relaxed break-words min-w-0">{l}</span>
              </div>
            ))}
            <div className="flex items-center gap-2">
              <span className={`${agent.color} opacity-60 font-mono text-[11px]`}>›</span>
              <span className="inline-block w-1.5 h-3 bg-current rounded opacity-70"
                style={{ animation: 'cursor-blink 1s step-end infinite' }}/>
            </div>
          </div>
        )}

        {/* Snippet when done */}
        {isDone && snippet && (
          <div className={`rounded border ${agent.border} ${agent.bg} p-2.5 text-[11px] font-mono ${agent.color} leading-relaxed`}
            style={{ animation: 'fade-in 0.4s ease' }}>
            {snippet}
          </div>
        )}
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════
   PHASE 2 — RUNNING
═══════════════════════════════════════════════════════════ */
const RunningPhase = ({ agentStatuses, agentData, agentLogs, logs, logsRef, loading, completedCount, pipelineComplete, onViewReport, error }) => {
  const pct = Math.round((completedCount / PIPELINE.length) * 100);
  const triageResult = agentData['01'] || {};
  const tier = triageResult.urgency_tier;
  const urg = URGENCY[tier] || URGENCY[3];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

      {/* Agent chain — left 7 cols */}
      <div className="lg:col-span-7 flex flex-col gap-4">

        {/* Header */}
        <div className="rounded border border-border bg-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-muted/20">
            <div className="flex items-center gap-3">
              <span className="relative flex w-2 h-2">
                <span className="absolute inset-0 rounded bg-primary opacity-70"
                  style={{ animation: 'ping-dot 1.6s ease-in-out infinite' }}/>
                <span className="relative block w-2 h-2 rounded bg-primary"/>
              </span>
              <span className="text-xs font-bold font-mono text-foreground uppercase tracking-wider">
                Agential Consensus Chain — Live
              </span>
            </div>
            <Badge className="text-primary bg-primary/10 border-primary/20">
              {completedCount} / {PIPELINE.length} agents
            </Badge>
          </div>

          {/* Progress bar */}
          <div className="px-5 py-2 border-b border-border/50">
            <div className="h-1 w-full bg-border rounded overflow-hidden">
              <div className="h-full bg-primary rounded transition-all duration-700"
                style={{ width: `${pct}%` }}/>
            </div>
          </div>

          {/* Agent nodes */}
          <div className="p-5">
            {PIPELINE.map((agent, i) => (
              <AgentNode
                key={agent.id}
                agent={agent}
                status={agentStatuses[agent.id]}
                data={agentData[agent.id]}
                logs={agentLogs[agent.id] || []}
                isLast={i === PIPELINE.length - 1}
              />
            ))}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="rounded border border-red-500/25 bg-red-500/5 p-4 flex gap-3">
            <AlertTriangle size={14} className="text-red-500 shrink-0 mt-0.5"/>
            <div>
              <p className="text-xs font-semibold text-red-500 m-0">Agent connection issue</p>
              <p className="text-[11px] text-muted-foreground/60 m-0 mt-0.5 font-mono">{error}</p>
            </div>
          </div>
        )}

        {/* View report button — disabled until pipeline complete */}
        <button
          onClick={onViewReport}
          disabled={!pipelineComplete}
          className={[
            'w-full h-11 rounded border text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-300',
            pipelineComplete
              ? 'bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:shadow-[0_0_0_3px_hsl(var(--primary)/0.2)] cursor-pointer'
              : 'bg-muted text-muted-foreground border-border cursor-not-allowed opacity-40',
          ].join(' ')}
        >
          {!pipelineComplete ? (
            <>
              <Loader2 className="animate-spin" variant="icon" />
              Agents working — report unavailable until complete
            </>
          ) : (
            <>
              <CheckCircle2 size={14}/>
              View Clinical Intelligence Report
              <ArrowRight size={14}/>
            </>
          )}
        </button>
      </div>

      {/* Right — triage card + log terminal */}
      <div className="lg:col-span-5 flex flex-col gap-4">

        {/* Triage result card — appears as soon as agent 01 completes */}
        {agentData['01'] && (
          <div className={`rounded border p-5 flex flex-col gap-4`}
            style={{ animation: 'fade-in 0.4s ease' }}
            // use Tailwind-compatible urgency approach
          >
            <div className={`rounded border p-5 flex flex-col gap-4 ${
              tier === 1 ? 'bg-red-500/5 border-red-500/25' :
              tier === 2 ? 'bg-orange-500/5 border-orange-500/25' :
              tier === 3 ? 'bg-amber-500/5 border-amber-500/25' :
              tier === 4 ? 'bg-primary/5 border-primary/25' :
                           'bg-blue-500/5 border-blue-500/25'
            }`}>
              <div className="flex items-start justify-between">
                <div>
                  <SLabel>Triage Result · Agent 01</SLabel>
                  <p className={`text-xl font-black tracking-tight m-0 mt-1 ${urg.cls}`}>{urg.label}</p>
                </div>
                <div className="text-right">
                  <SLabel>Target Response</SLabel>
                  <p className={`text-base font-black font-mono m-0 mt-1 ${urg.cls}`}>{urg.wait}</p>
                </div>
              </div>
              <p className="text-sm text-foreground/70 leading-relaxed m-0">
                {triageResult.recommended_action || triageResult.triage_summary || 'Processing recommendation…'}
              </p>
              {triageResult.icd10_hints?.[0] && (
                <div className="flex gap-2 flex-wrap">
                  <Badge className={urg.pill}>ICD-10: {triageResult.icd10_hints[0].code}</Badge>
                  {triageResult.news2_estimate > 0 && <Badge className={urg.pill}>NEWS2: {triageResult.news2_estimate}</Badge>}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Live log terminal */}
        <div className="flex-1 rounded border border-border bg-card flex flex-col overflow-hidden" style={{ minHeight: 280 }}>
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-muted/20 shrink-0">
            <div className="flex items-center gap-2">
              <span className="relative flex w-1.5 h-1.5">
                <span className="absolute inset-0 rounded bg-primary opacity-70"
                  style={{ animation: 'ping-dot 1.6s ease-in-out infinite' }}/>
                <span className="relative block w-1.5 h-1.5 rounded bg-primary"/>
              </span>
              <span className="text-[10px] font-black font-mono uppercase tracking-widest">Stream Log</span>
            </div>
            <span className="text-[10px] font-mono text-muted-foreground/40">{logs.length} events</span>
          </div>

          <div ref={logsRef} className="flex-1 overflow-y-auto p-4 flex flex-col gap-1.5">
            {logs.length === 0 && (
              <span className="text-[11px] text-muted-foreground/30 font-mono">Awaiting pipeline events…</span>
            )}
            {logs.map((log, i) => (
              <div key={i} className="flex gap-2.5 text-[11px] font-mono" style={{ animation: 'fade-in 0.3s ease' }}>
                <span className="text-muted-foreground/30 shrink-0">{log.time}</span>
                <span className={`shrink-0 font-bold ${log.agentId === 'SYS' ? 'text-muted-foreground/50' : 'text-primary/60'}`}>
                  [{log.agentId}]
                </span>
                <span className={`leading-relaxed break-words min-w-0 ${
                  log.type === 'success' ? 'text-primary' :
                  log.type === 'error'   ? 'text-red-500' :
                  log.type === 'warn'    ? 'text-amber-500' :
                  log.type === 'data'    ? 'text-blue-500 dark:text-blue-400' :
                                           'text-muted-foreground/60'
                }`}>{log.msg}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Manual advance — only if ≥1 complete */}
        {completedCount >= 1 && !pipelineComplete && (
          <button
            onClick={onViewReport}
            className="h-9 rounded border border-border bg-background text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-accent transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            View partial report
            <ChevronRight size={12}/>
          </button>
        )}
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════
   PHASE 3 — CLINICAL REPORT
═══════════════════════════════════════════════════════════ */
const ReportPhase = ({ agentData, onReset, navigate }) => {
  const tr  = agentData['01'] || {};
  const rsk = agentData['04'];
  const ds  = agentData['05'];
  const sch = agentData['02'];
  const tier = tr.urgency_tier || 3;
  const urg  = URGENCY[tier] || URGENCY[3];
  const appt = sch?.current_queue?.[0];

  const riskBarCls = (v) => v > 0.5 ? 'bg-red-500' : v > 0.3 ? 'bg-amber-500' : 'bg-primary';

  return (
    <div className="flex flex-col gap-6" style={{ animation: 'fade-in 0.5s ease' }}>

      {/* ── Urgency banner ── */}
      <div className={`rounded border overflow-hidden ${
        tier === 1 ? 'border-red-500/30' :
        tier === 2 ? 'border-orange-500/30' :
        tier === 3 ? 'border-amber-500/30' :
        tier === 4 ? 'border-primary/30' :
                     'border-blue-500/30'
      }`}>
        {/* Colour bar */}
        <div className={`h-1 w-full ${urg.bar}`}/>

        <div className="p-6 flex flex-col md:flex-row items-start md:items-center gap-6 bg-card">
          {/* Tier ring */}
          <div className="flex flex-col items-center gap-2 shrink-0">
            <div className={`w-20 h-20 rounded border-2 flex flex-col items-center justify-center ${
              tier === 1 ? 'border-red-500/40' : tier === 2 ? 'border-orange-500/40' : tier === 3 ? 'border-amber-500/40' : 'border-primary/40'
            }`}>
              <span className="text-[9px] font-mono text-muted-foreground/50 uppercase">Tier</span>
              <span className={`text-4xl font-black leading-none ${urg.cls}`}>{tier}</span>
            </div>
            <Badge className={urg.pill}>{urg.label}</Badge>
            <span className={`text-[10px] font-mono font-semibold ${urg.cls}`}>Within {urg.wait}</span>
          </div>

          {/* Recommendation + appointment */}
          <div className="flex-1 flex flex-col gap-4">
            <div>
              <SLabel>Primary Clinical Recommendation</SLabel>
              <h2 className="text-2xl font-black tracking-tight text-foreground m-0 mt-1.5 leading-tight">
                {tr.recommended_action || 'Seek clinical evaluation.'}
              </h2>
            </div>

            {/* Appointment card */}
            {appt && (
              <div className={`rounded border p-4 grid grid-cols-3 gap-4 ${
                tier <= 2 ? 'bg-red-500/5 border-red-500/20' : 'bg-card border-border'
              }`}>
                {[
                  { l: 'Clinician', v: appt.doctor_name },
                  { l: 'Appointment', v: (() => { const d = new Date(appt.slot); return isNaN(d) ? appt.slot : d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); })() },
                  { l: 'Priority Rank', v: `#${appt.priority_rank ?? 1}` },
                ].map(({ l, v }) => (
                  <div key={l}>
                    <p className="text-[9px] font-mono text-muted-foreground/50 uppercase m-0">{l}</p>
                    <p className="text-sm font-bold text-foreground m-0 mt-0.5">{v}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Tags */}
            <div className="flex gap-2 flex-wrap">
              {tr.icd10_hints?.slice(0, 3).map((h, i) => (
                <Badge key={i} className={urg.pill}>ICD-10: {h.code}</Badge>
              ))}
              {tr.news2_estimate > 0 && <Badge className={urg.pill}>NEWS2: {tr.news2_estimate}</Badge>}
              {tr.red_flags_detected?.slice(0, 2).map((f, i) => (
                <Badge key={i} className="text-red-500 bg-red-500/10 border-red-500/25">⚑ {f}</Badge>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Secondary grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Risk panel */}
        <div className="rounded border border-border bg-card p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <SLabel>📊 Risk Analysis · 04</SLabel>
            <Badge className="text-amber-500 bg-amber-500/10 border-amber-500/25">{rsk?.risk_tier ?? 'Low'}</Badge>
          </div>
          {rsk ? (
            <div className="flex flex-col gap-4">
              <RiskBar label="Deterioration" value={rsk.deterioration_risk ?? 0} barCls={riskBarCls(rsk.deterioration_risk)}/>
              <RiskBar label="Readmission"   value={rsk.readmission_risk   ?? 0} barCls={riskBarCls(rsk.readmission_risk)}/>
              <RiskBar label="Complication"  value={rsk.complication_risk  ?? 0} barCls={riskBarCls(rsk.complication_risk)}/>

              {rsk.narrative_summary && (
                <p className="text-[11px] text-muted-foreground leading-relaxed m-0 border-t border-border pt-3">
                  {rsk.narrative_summary}
                </p>
              )}

              {rsk.recommended_interventions?.length > 0 && (
                <div className="flex flex-col gap-1.5 pt-1">
                  <SLabel>Interventions</SLabel>
                  {rsk.recommended_interventions.map((item, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs text-foreground">
                      <div className="w-1.5 h-1.5 rounded bg-primary shrink-0"/>
                      {item}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground/40 italic">Awaiting risk model output…</p>
          )}
        </div>

        {/* Decision support */}
        <div className="lg:col-span-2 rounded border border-border bg-card p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <SLabel>🧠 Decision Support · 05</SLabel>
            <Badge className="text-violet-500 bg-violet-500/10 border-violet-500/25">NICE Guidelines</Badge>
          </div>
          {ds ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Differentials */}
              <div className="flex flex-col gap-3">
                <SLabel>Differential Diagnoses</SLabel>
                {(ds.differential_diagnoses ?? []).slice(0, 4).map((d, i) => (
                  <div key={i} className="flex flex-col gap-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-foreground">{d.condition || d.name}</span>
                      <span className="font-mono font-bold text-primary">{Math.round((d.probability ?? d.confidence ?? 0.5) * 100)}%</span>
                    </div>
                    <div className="h-1 w-full bg-border rounded overflow-hidden">
                      <div className="h-full bg-primary rounded transition-all duration-700"
                        style={{ width: `${Math.round((d.probability ?? d.confidence ?? 0.5) * 100)}%` }}/>
                    </div>
                    {d.reasoning && <p className="text-[10px] text-muted-foreground/50 m-0">{d.reasoning}</p>}
                  </div>
                ))}
                {!ds.differential_diagnoses?.length && (
                  <p className="text-xs text-muted-foreground/40 italic">No differentials for this tier.</p>
                )}
              </div>

              {/* Investigations */}
              <div className="flex flex-col gap-2">
                <SLabel>Recommended Investigations</SLabel>
                {(ds.recommended_investigations ?? []).slice(0, 5).map((inv, i) => (
                  <div key={i} className="flex items-center gap-2.5 p-2.5 rounded border border-border bg-muted/20">
                    <div className={`w-2 h-2 rounded shrink-0 ${
                      inv.priority === 'Stat' ? 'bg-red-500' : inv.priority === 'Urgent' ? 'bg-amber-500' : 'bg-primary'
                    }`} style={inv.priority === 'Stat' ? { animation: 'ping-dot 1.6s ease-in-out infinite' } : undefined}/>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground truncate">{inv.test_name || inv.test}</span>
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                          inv.priority === 'Stat' ? 'bg-red-500 text-white' : 'bg-muted text-muted-foreground'
                        }`}>{inv.priority}</span>
                      </div>
                      {inv.purpose && <p className="text-[10px] text-muted-foreground/50 m-0 truncate">{inv.purpose}</p>}
                    </div>
                  </div>
                ))}
                {!ds.recommended_investigations?.length && (
                  <div className="py-6 flex items-center justify-center rounded border border-dashed border-border">
                    <span className="text-[10px] text-muted-foreground/30 font-mono uppercase">Routine Monitoring</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground/40 italic">Decision support processing via Redis stream…</p>
          )}
        </div>
      </div>

      {/* ── Pipeline trace ── */}
      <div className="rounded border border-border bg-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/10">
          <SLabel>Full Pipeline Trace</SLabel>
          <div className="flex gap-1.5 items-center">
            {PIPELINE.map(a => (
              <div key={a.id} title={`Agent ${a.id} — ${a.name}`}
                className={`w-2 h-2 rounded transition-all duration-500 ${agentData[a.id] ? a.bg.replace('/10', '/80') : 'bg-border'}`}/>
            ))}
          </div>
        </div>
        <div className="divide-y divide-border/30">
          {PIPELINE.map(a => (
            <div key={a.id} className="flex items-center gap-4 px-5 py-3 hover:bg-muted/5 transition-colors">
              <span className={`text-[10px] font-black font-mono w-8 shrink-0 ${agentData[a.id] ? a.color : 'text-muted-foreground/30'}`}>
                [{a.id}]
              </span>
              <a.Icon size={13} className={agentData[a.id] ? a.color : 'text-muted-foreground/25'}/>
              <div className="flex-1 min-w-0">
                <span className="text-xs font-semibold text-foreground">{a.name}</span>
                <span className="text-[10px] text-muted-foreground/50 ml-2">{a.role}</span>
              </div>
              {agentData[a.id]
                ? <Badge className={`${a.color} ${a.bg} ${a.border}`}><CheckCircle2 size={8}/> Complete</Badge>
                : <Badge className="text-muted-foreground/30 bg-muted/20 border-border/30">Pending</Badge>
              }
            </div>
          ))}
        </div>
      </div>

      {/* ── Actions ── */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t border-border">
        <button onClick={onReset}
          className="text-xs font-mono text-muted-foreground/50 hover:text-primary transition-colors bg-transparent border-none cursor-pointer p-0 flex items-center gap-1.5">
          <ArrowRight size={11} className="rotate-180"/> New Assessment
        </button>
        <div className="flex gap-3">
          <button onClick={() => navigate('/portal/chat')}
            className="h-10 px-6 rounded border border-border bg-background text-xs font-semibold text-foreground hover:bg-accent transition-all cursor-pointer flex items-center gap-2">
            <MessageSquare size={13}/> Chat with AI Assistant
          </button>
          <button onClick={() => navigate('/portal/appointments')}
            className="h-10 px-7 rounded border border-primary bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-all hover:shadow-[0_0_0_3px_hsl(var(--primary)/0.2)] cursor-pointer flex items-center gap-2">
            Manage Appointment <ArrowRight size={13}/>
          </button>
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT
═══════════════════════════════════════════════════════════ */
const Symptoms = () => {
  const { token, user } = useAuth();
  const { lastMessage } = useEventBus();
  const navigate = useNavigate();
  const logsRef  = useRef(null);
  const pollRef  = useRef(null);

  const [phase,            setPhase]            = useState('input');
  const [loading,          setLoading]          = useState(false);
  const [error,            setError]            = useState(null);
  const [agentStatuses,    setAgentStatuses]    = useState(initialStatuses);
  const [agentData,        setAgentData]        = useState({});
  const [agentLogs,        setAgentLogs]        = useState(() => PIPELINE.reduce((a, p) => ({ ...a, [p.id]: [] }), {}));
  const [logs,             setLogs]             = useState([]);
  const [triageId,         setTriageId]         = useState(null);
  const [patientId,        setPatientId]        = useState(null);
  const [pipelineComplete, setPipelineComplete] = useState(false);

  /* Auto-scroll log */
  useEffect(() => { logsRef.current?.scrollTo({ top: logsRef.current.scrollHeight, behavior: 'smooth' }); }, [logs]);

  const addLog = useCallback((agentId, msg, type = 'info') => {
    const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLogs(prev => [...prev.slice(-100), { time, agentId, msg, type }]);
  }, []);

  const addAgentLog = useCallback((agentId, msg) => {
    setAgentLogs(prev => ({ ...prev, [agentId]: [...(prev[agentId] || []).slice(-5), msg] }));
  }, []);

  const markComplete = useCallback((agentId, data) => {
    setAgentStatuses(prev => ({ ...prev, [agentId]: 'complete' }));
    if (data) setAgentData(prev => ({ ...prev, [agentId]: data }));
  }, []);

  /* WebSocket handler */
  useEffect(() => {
    if (!lastMessage || phase !== 'running') return;
    const { stream, data } = lastMessage;
    const pid = patientId || user?.patient_id || user?.id;
    const msgPid = data?.patient_id || data?.last_event?.patient_id;
    const msgTid = data?.triage_id  || data?.last_event?.triage_id;
    const isMatch = (pid && msgPid && msgPid === pid) || (triageId && msgTid && msgTid === triageId);

    const agent = PIPELINE.find(a => a.stream === stream);
    if (!agent || (!isMatch && pid && msgPid)) return;

    addLog(agent.id, `[${agent.name}] ${stream} received`, 'success');
    markComplete(agent.id, data);

    if (stream === 'triage_result') {
      addAgentLog('01', `Urgency Tier ${data.urgency_tier}: ${data.urgency_label}`);
      addAgentLog('01', `Recommended: ${data.recommended_action}`);
      addLog('01', `Tier ${data.urgency_tier} — ${data.urgency_label}`, 'data');
      if (String(data.urgency_tier) !== '1') { markComplete('10', { bypassed: true }); addLog('10', 'Emergency protocol bypassed — patient stable.', 'info'); }
      setAgentStatuses(prev => ({ ...prev, '06': 'active' }));
      addAgentLog('06', 'Triage result received — committing to EHR…');
    }
    if (stream === 'ehr_updated') {
      addAgentLog('06', `EHR sync: ${data.status}`);
      addLog('06', `EHR synchronised — patient ${data.patient_id}`, 'success');
      setAgentStatuses(prev => ({ ...prev, '04': 'active' }));
      addAgentLog('04', 'EHR ready — calculating deterioration risk…');
    }
    if (stream === 'risk_score_updated') {
      addAgentLog('04', `Risk tier: ${data.risk_tier}`);
      addAgentLog('04', `Deterioration ${Math.round((data.deterioration_risk ?? 0) * 100)}% · Readmission ${Math.round((data.readmission_risk ?? 0) * 100)}%`);
      addLog('04', `Risk: ${data.risk_tier}`, 'data');
      setAgentStatuses(prev => ({ ...prev, '07': 'active', '05': 'active' }));
    }
    if (stream === 'medication_ready') {
      const alerts = data?.medication_report?.drug_alerts?.length || 0;
      addAgentLog('07', `Drug interactions screened. Alerts: ${alerts}`);
      addLog('07', `Medication screen complete — ${alerts} alert(s)`, alerts > 0 ? 'warn' : 'data');
    }
    if (stream === 'decision_ready') {
      addAgentLog('05', `${data?.differential_diagnoses?.length ?? 0} differentials generated`);
      addLog('05', `Decision support ready — ${data?.differential_diagnoses?.length ?? 0} differentials`, 'data');
      setAgentStatuses(prev => ({ ...prev, '02': 'active' }));
      addAgentLog('02', 'Clinical assessment ready — optimising appointment queue…');
    }
    if (stream === 'appointment_scheduled') {
      const slot = data?.current_queue?.[0];
      if (slot) {
        const dt = new Date(slot.slot);
        addAgentLog('02', `Doctor: ${slot.doctor_name}`);
        addAgentLog('02', `Slot: ${isNaN(dt) ? slot.slot : dt.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`);
        addLog('02', `Assigned: ${slot.doctor_name}`, 'data');
      }
    }

    /* Check completion */
    setAgentStatuses(current => {
      const done = Object.keys(current).filter(id => current[id] === 'complete');
      const mandatory = ['01', '06', '04', '05'];
      const coreDone = mandatory.every(id => done.includes(id));
      if ((coreDone && done.includes('02')) && !pipelineComplete) {
        setPipelineComplete(true);
        addLog('SYS', 'Agential consensus complete — clinical report ready.', 'success');
      }
      return current;
    });
  }, [lastMessage, phase, patientId, triageId]);

  const handleSubmit = async ({ symptoms, duration, severity, conditions, meds }) => {
    const pid = user?.patient_id || user?.id || 'PATIENT-001';
    setPatientId(pid);
    setPhase('running');
    setLoading(true);
    setError(null);
    setAgentStatuses({ ...initialStatuses(), '01': 'active' });
    setAgentData({});
    setLogs([]);
    setAgentLogs(PIPELINE.reduce((a, p) => ({ ...a, [p.id]: [] }), {}));
    setPipelineComplete(false);

    addLog('SYS', 'Initiating multi-agent diagnostic pipeline…', 'info');
    addLog('SYS', `Patient: ${pid} · Severity: ${severity[0]}/10 · Duration: ${duration[0]}d`, 'info');
    addAgentLog('01', `Analysing: "${symptoms.slice(0, 60)}…"`);
    addAgentLog('01', `Duration: ${duration[0]}d · Severity: ${severity[0]}/10`);

    try {
      const res = await fetch(`${BASE_URL}/api/triage/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          patient_id: pid, symptoms: symptoms.trim(),
          severity: severity[0], duration: duration[0],
          age: user?.age || 35, sex: user?.sex || 'Unknown',
          conditions: conditions.split(',').map(s => s.trim()).filter(Boolean),
          medications: meds.split(',').map(s => s.trim()).filter(Boolean),
        }),
      });
      const result = await res.json();
      if (!res.ok || result.error) throw new Error(result.message || result.error || `${res.status}`);

      setTriageId(result.triage_id);
      markComplete('01', result);
      addLog('01', `Triage: Tier ${result.urgency_tier} — ${result.urgency_label}`, 'success');
      addAgentLog('01', `Tier ${result.urgency_tier}: ${result.urgency_label}`);
      addAgentLog('01', `Action: ${result.recommended_action}`);
      addLog('SYS', 'Orchestrator triggered — downstream agents activating via Redis Streams…', 'info');
      setAgentStatuses(prev => ({ ...prev, '06': 'active' }));
      setLoading(false);
      startPolling(pid, result.triage_id);
    } catch (err) {
      setError(err.message);
      addLog('SYS', `Error: ${err.message}`, 'error');
      setLoading(false);
    }
  };

  const startPolling = (pid, tid) => {
    if (pollRef.current) clearInterval(pollRef.current);
    let attempts = 0;
    pollRef.current = setInterval(async () => {
      if (++attempts > 200) { clearInterval(pollRef.current); return; }
      try {
        const r = await fetch(`${BASE_URL}/api/triage/history/${pid}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (!r.ok) return;
        const records = await r.json();
        const latest = records?.[0];
        if (!latest) return;
        setAgentStatuses(prev => {
          const n = { ...prev };
          if (n['06'] !== 'complete') { n['06'] = 'complete'; if (n['04'] === 'pending') n['04'] = 'active'; addLog('06', 'EHR synced (poll fallback).', 'success'); }
          return n;
        });
        if (latest.risk_analysis && !agentData['04']) { markComplete('04', latest.risk_analysis); addLog('04', 'Risk data loaded.', 'data'); }
        if (latest.medication_analysis && !agentData['07']) { markComplete('07', latest.medication_analysis); addLog('07', 'Medication data loaded.', 'data'); }
        if (latest.decision_support && !agentData['05']) {
          markComplete('05', latest.decision_support); markComplete('02', { auto: true });
          addLog('05', 'Decision support loaded.', 'success');
          clearInterval(pollRef.current);
          setPipelineComplete(true);
        }
      } catch (_) {}
    }, 3000);
  };

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  const handleReset = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    setPhase('input'); setError(null); setLoading(false);
    setAgentStatuses(initialStatuses()); setAgentData({});
    setLogs([]); setTriageId(null); setPipelineComplete(false);
    setAgentLogs(PIPELINE.reduce((a, p) => ({ ...a, [p.id]: [] }), {}));
  };

  const completedCount = Object.values(agentStatuses).filter(s => s === 'complete').length;

  return (
    <div className="w-full max-w-6xl mx-auto pb-20 flex flex-col gap-6">
      <style>{`
        @keyframes spin            { to { transform:rotate(360deg); } }
        @keyframes ping-dot        { 0%,100%{transform:scale(1);opacity:.65;} 50%{transform:scale(2.2);opacity:0;} }
        @keyframes agent-pulse     { 0%,100%{box-shadow:0 0 0 0 hsl(var(--primary)/0.4);} 50%{box-shadow:0 0 0 6px hsl(var(--primary)/0);} }
        @keyframes ring-pulse      { 0%,100%{transform:scale(1);opacity:.6;} 50%{transform:scale(1.4);opacity:0;} }
        @keyframes fade-in         { from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);} }
        @keyframes blink-badge     { 0%,100%{opacity:1;} 50%{opacity:.5;} }
        @keyframes cursor-blink    { 0%,100%{opacity:1;} 50%{opacity:0;} }
        @keyframes shimmer         { 0%{background-position:-200% 0;} 100%{background-position:200% 0;} }
        .au { animation: fade-in 0.4s ease both; }
      `}</style>
       <div className="gw-grid-bg" />
      <div className="gw-glow" />

      {/* ── Header ── */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <div className="w-11 h-11 rounded flex items-center justify-center bg-primary/10 border border-primary/20 text-primary">
            <Logo variant="icon" size="sm"/>
          </div>
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground m-0">Diagnostic Swarm</h1>
            <p className="text-xs text-muted-foreground font-mono m-0 opacity-50">7-Agent Pipeline · Redis Streams · Clinical Grade</p>
          </div>
        </div>

        {/* Phase breadcrumb */}
        <div className="flex items-center gap-2 font-mono text-[10px] tracking-widest uppercase">
          {['Input', 'Running', 'Report'].map((p, i) => (
            <React.Fragment key={p}>
              {i > 0 && <span className="text-muted-foreground/25">›</span>}
              <span className={phase === p.toLowerCase() ? 'text-primary font-black' : 'text-muted-foreground/35'}>
                {p}
              </span>
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Back nav */}
      <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground/40">
        <span>Portal</span><span>›</span>
        <span className="text-foreground font-semibold">Symptom Checker</span>
        <button onClick={() => navigate('/portal')}
          className="ml-auto flex items-center gap-1.5 text-muted-foreground/40 hover:text-primary transition-colors bg-transparent border-none cursor-pointer p-0 text-xs font-mono">
          <ArrowRight size={11} className="rotate-180"/> Back to Hub
        </button>
      </div>

      {/* ── Phases ── */}
      <div className="au">
        {phase === 'input' && <InputForm onSubmit={handleSubmit}/>}
        {phase === 'running' && (
          <RunningPhase
            agentStatuses={agentStatuses}
            agentData={agentData}
            agentLogs={agentLogs}
            logs={logs}
            logsRef={logsRef}
            loading={loading}
            completedCount={completedCount}
            pipelineComplete={pipelineComplete}
            onViewReport={() => setPhase('report')}
            error={error}
          />
        )}
        {phase === 'report' && (
          <ReportPhase agentData={agentData} onReset={handleReset} navigate={navigate}/>
        )}
      </div>
    </div>
  );
};

export default Symptoms;