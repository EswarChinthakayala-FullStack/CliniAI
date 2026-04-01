import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Progress } from '../../components/ui/progress';
import Logo from '../../components/Logo';
import {
  BrainCircuit,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  ChevronRight,
  ArrowLeft,
  Lightbulb,
  Search,
  ShieldAlert,
  BookOpen,
  Loader2,
} from 'lucide-react';

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) — no rounded-md / rounded-lg / rounded-xl anywhere.
   ───────────────────────────────────────────────────────────────────────────── */

const MOCK = {
  primaryImpression: 'Possible Acute Coronary Syndrome',
  confidence: 84,
  differentials: [
    { condition: 'Unstable Angina',               probability: 78, reasoning: 'Strong correlation with chest pain and rising troponin markers.',                              evidenceCount: 12 },
    { condition: 'Gastroesophageal Reflux (GERD)', probability: 22, reasoning: 'Symptom similarity noted, but vital anomalies suggest cardiac origin.',                       evidenceCount: 4  },
    { condition: 'Pulmonary Embolism',             probability: 12, reasoning: 'Low probability based on current d-dimer and respiratory data.',                              evidenceCount: 3  },
  ],
  alerts: [
    { type: 'critical', title: 'High Cardiovascular Risk', desc: 'Predictive model (Agent 04) indicates 45% risk increase for major adverse event within 48h.' },
    { type: 'warning',  title: 'Drug Interaction',         desc: 'Patient\'s current Lisinopril may interact with planned Ibuprofen therapy. Recommend Naproxen alternative.' },
  ],
  checklist: [
    { item: 'Immediate 12-lead ECG',               completed: true  },
    { item: 'Serial Troponin mapping (T+2h, T+4h)', completed: false },
    { item: 'Diagnostic Echocardiogram',            completed: false },
    { item: 'Verify Anticoagulant Status',          completed: true  },
  ],
  evidence: [
    { source: 'Lancet Digital Health (2023)',  title: 'AI in Cardiac Triage'              },
    { source: 'AHA Guidelines',               title: 'Management of Acute Chest Pain'    },
    { source: 'Internal Knowledge Base',      title: 'Similar Patient Cohort #412'       },
  ],
};

/* ── probability → colour ─────────────────────────────────────────────────── */
function probColour(p) {
  if (p >= 60) return 'text-red-500';
  if (p >= 30) return 'text-amber-500';
  return 'text-emerald-500';
}
function probBar(p) {
  if (p >= 60) return 'bg-red-500';
  if (p >= 30) return 'bg-amber-500';
  return 'bg-emerald-500';
}

/* ════════════════════════════════════════════════════════════
   MAIN
════════════════════════════════════════════════════════════ */
export default function DecisionSupport() {
  const { id }        = useParams();
  const [loading, setLoading]         = useState(true);
  const [decisionData, setDecisionData] = useState(null);
  const [checklist,   setChecklist]   = useState([]);

  useEffect(() => {
    setLoading(true);
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
    fetch(`${apiUrl}/api/clinical/decision-support/${id}`)
      .then(res => res.json())
      .then(data => {
        if (data.error) {
           console.error("Decision Support Error:", data.error);
           setDecisionData(MOCK); // Fallback to mock for now if agent is down
           setChecklist(MOCK.checklist.map(c => ({ ...c })));
        } else {
           setDecisionData(data);
           setChecklist(data.checklist.map(c => ({ ...c })));
        }
        setLoading(false);
      })
      .catch(err => {
        console.error("Fetch failed:", err);
        setDecisionData(MOCK);
        setChecklist(MOCK.checklist.map(c => ({ ...c })));
        setLoading(false);
      });
  }, [id]);

  const toggleCheck = (i) =>
    setChecklist(prev => prev.map((c, idx) => idx === i ? { ...c, completed: !c.completed } : c));

  /* ── loading ── */
  if (loading) {
    return (
      <div className="flex h-[70vh] flex-col items-center justify-center gap-5 text-zinc-400 dark:text-zinc-600">
        <Logo className="animate-spin" variant="icon" />
        <div className="text-center space-y-1.5">
          <p className="font-mono text-[12px] font-semibold uppercase tracking-[0.15em] text-zinc-700 dark:text-zinc-300">
            Querying Diagnostic Oracle
          </p>
          <p className="text-[12px] text-zinc-400 dark:text-zinc-600 max-w-xs">
            Agent 05 is orchestrating multi-agent analysis including genomic, EHR, and real-time vital telemetry…
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500">
      <div className="gw-grid-bg" />
      <div className="gw-glow" />
      {/* ── Page header ─────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5 pb-7 border-b border-zinc-200 dark:border-zinc-800">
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
                AI Clinical Insights
              </h1>
              <Badge className="rounded font-mono text-[9px] font-bold border bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/10 px-2 h-4 pointer-events-none gap-1">
                <span className="h-1 w-1 rounded-full bg-emerald-500 animate-pulse" />
                Agent 05 · Active
              </Badge>
            </div>
            <div className="space-y-1 mt-1">
              <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
                Cross-referencing global clinical knowledge nodes for ID: {id}
              </p>
              {decisionData.symptomText && (
                <p className="text-[13px] font-medium text-emerald-600 dark:text-emerald-400/90 italic">
                  Chief Complaint: "{decisionData.symptomText}"
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Primary impression card */}
        <Card className="w-full sm:w-80 rounded border border-emerald-500/20 bg-emerald-500/5 dark:bg-emerald-500/[0.04] shadow-none shrink-0">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                Primary Prediction
              </span>
              <span className="font-mono text-[11px] font-bold text-emerald-500">
                {decisionData.confidence}% CL
              </span>
            </div>
            <p className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug italic">
              "{decisionData.primaryImpression}"
            </p>
            <div className="pt-1">
              <Progress
                value={decisionData.confidence}
                className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Main grid ───────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

        {/* ── Left: differentials + alerts ── */}
        <div className="xl:col-span-2 space-y-8">

          {/* Differential diagnosis */}
          <section>
            <div className="flex items-center gap-2 mb-4">
              <Lightbulb size={14} className="text-amber-500" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-500">
                Weighted Differentials
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {decisionData.differentials.map((diff, i) => (
                <Card
                  key={i}
                  className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden transition-all hover:border-emerald-500/30 hover:shadow-[0_0_0_1px_rgba(62,207,142,0.08)]"
                >
                  {/* probability bar */}
                  <div
                    className={`h-[3px] w-full ${probBar(diff.probability)} opacity-70`}
                    style={{ width: '100%' }}
                  />
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug">
                        {diff.condition}
                      </p>
                      <span className={`font-mono text-[13px] font-bold shrink-0 ${probColour(diff.probability)}`}>
                        {diff.probability}%
                      </span>
                    </div>

                    {/* mini bar */}
                    <div className="h-1 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${probBar(diff.probability)} transition-all duration-500`}
                        style={{ width: `${diff.probability}%` }}
                      />
                    </div>

                    <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      {diff.reasoning}
                    </p>

                    <div className="flex items-center justify-between pt-1 border-t border-zinc-100 dark:border-zinc-800">
                      <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold text-zinc-400 dark:text-zinc-600">
                        <BookOpen size={10} />
                        {diff.evidenceCount} citations
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 rounded gap-0.5 px-2 text-[11px] font-semibold font-mono text-zinc-400 dark:text-zinc-600 hover:text-emerald-500 hover:bg-emerald-500/10 transition-colors"
                      >
                        Review <ChevronRight size={10} />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          {/* Safety alerts */}
          <section>
            <div className="flex items-center gap-2 mb-4">
              <ShieldAlert size={14} className="text-red-500" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-500">
                Safety Alerts & Interventions
              </span>
            </div>

            <div className="space-y-2">
              {decisionData.alerts.map((alert, i) => {
                const isCrit = alert.type === 'critical';
                return (
                  <div
                    key={i}
                    className={`
                      relative flex items-start gap-4 rounded border px-5 py-4 overflow-hidden
                      ${isCrit
                        ? 'border-red-500/20 bg-red-500/5 dark:bg-red-500/[0.04]'
                        : 'border-amber-500/20 bg-amber-500/5 dark:bg-amber-500/[0.04]'}
                    `}
                  >
                    {/* left accent bar */}
                    <div className={`absolute inset-y-0 left-0 w-[3px] ${isCrit ? 'bg-red-500' : 'bg-amber-500'}`} />
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded border mt-0.5
                      ${isCrit
                        ? 'border-red-500/20 bg-red-500/10 text-red-500'
                        : 'border-amber-500/20 bg-amber-500/10 text-amber-500'}`}
                    >
                      <AlertTriangle size={14} />
                    </div>
                    <div>
                      <p className={`text-[12px] font-semibold mb-0.5 ${isCrit ? 'text-red-500' : 'text-amber-500'}`}>
                        {alert.title}
                      </p>
                      <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                        {alert.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* ── Right: checklist + evidence ── */}
        <div className="space-y-5">

          {/* Recommended actions */}
          <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
            <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 space-y-1">
              <CardTitle className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
                <CheckCircle2 size={14} className="text-emerald-500" />
                Recommended Actions
              </CardTitle>
              <CardDescription className="font-mono text-[10px] uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                Validation required by attending MD
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-2">
              {checklist.map((item, i) => (
                <button
                  key={i}
                  onClick={() => toggleCheck(i)}
                  className={`
                    w-full flex items-center gap-3 px-3 py-3 rounded border text-left
                    transition-all cursor-pointer group
                    ${item.completed
                      ? 'border-emerald-500/20 bg-emerald-500/5 dark:bg-emerald-500/[0.04]'
                      : 'border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/30 hover:border-emerald-500/25'}
                  `}
                >
                  {/* checkbox */}
                  <div className={`
                    flex h-4 w-4 shrink-0 items-center justify-center rounded border-2 transition-colors
                    ${item.completed
                      ? 'border-emerald-500 bg-emerald-500'
                      : 'border-zinc-300 dark:border-zinc-600 group-hover:border-emerald-500'}
                  `}>
                    {item.completed && <CheckCircle2 size={10} className="text-zinc-950" strokeWidth={3} />}
                  </div>
                  <span className={`text-[12px] font-medium leading-snug flex-1 text-left
                    ${item.completed
                      ? 'line-through text-zinc-400 dark:text-zinc-600'
                      : 'text-zinc-700 dark:text-zinc-300'}
                  `}>
                    {item.item}
                  </span>
                </button>
              ))}
            </CardContent>
          </Card>

          {/* Evidence artifacts */}
          <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
            <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
              <CardTitle className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
                <Search size={13} className="text-emerald-500" />
                Evidence Artifacts
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {decisionData.evidence.map((ev, i, arr) => (
                <div
                  key={i}
                  className={`
                    flex flex-col gap-0.5 px-5 py-3.5 group cursor-pointer
                    hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors
                    ${i < arr.length - 1 ? 'border-b border-zinc-100 dark:border-zinc-800' : ''}
                  `}
                >
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-500">
                    {ev.source}
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[12px] font-semibold text-zinc-800 dark:text-zinc-200">
                      {ev.title}
                    </p>
                    <ExternalLink
                      size={11}
                      className="text-zinc-300 dark:text-zinc-700 group-hover:text-emerald-500 transition-colors shrink-0"
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          <Loader2 size={11} className="animate-spin text-emerald-500" />
          Live Optimisation Cycle: 2s
        </div>
        <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          Federated Clinical Intelligence Layer
        </div>
      </div>

    </div>
  );
}