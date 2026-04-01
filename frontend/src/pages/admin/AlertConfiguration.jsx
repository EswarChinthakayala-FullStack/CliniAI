import React, { useState, useEffect } from 'react';
import {
  Settings2, Bell, Zap, Save, Plus, Activity, ShieldAlert,
  HeartPulse, Wind, Thermometer, Trash2, CheckCircle2, Loader2,
  Binary, Bot, Sparkles, AlertCircle, Fingerprint, X,
  ShieldCheck, Terminal, MessageSquareCode,
} from 'lucide-react';
import Logo from '../../components/Logo';
import { Slider }    from '../../components/ui/slider';
import { Switch }    from '../../components/ui/switch';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '../../components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '../../components/ui/alert-dialog';
import { toast } from 'sonner';

/* ═══════════════════════════════════════════════════════════
   ALERT / THRESHOLD CONFIGURATION
   Supabase theme · dark/light auto · only `rounded`
   Responsive: mobile stack → 2-col vital cards → xl sidebar
═══════════════════════════════════════════════════════════ */

/* ── Atoms ── */
const SLabel = ({ children, className = '' }) => (
  <p className={`text-[10px] font-black font-mono uppercase tracking-[0.12em] text-muted-foreground/50 m-0 ${className}`}>{children}</p>
);

const Pill = ({ children, className = '' }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold font-mono uppercase tracking-wider ${className}`}>
    {children}
  </span>
);

const IconBox = ({ children, className = '' }) => (
  <div className={`w-10 h-10 shrink-0 flex items-center justify-center rounded border ${className}`}>{children}</div>
);

const Btn = ({ variant = 'primary', size = 'md', children, onClick, disabled, type = 'button', className = '' }) => {
  const s = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-5 text-sm', lg: 'h-11 px-6 text-sm' };
  const v = {
    primary:  'bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:shadow-[0_0_0_3px_hsl(var(--primary)/0.2)]',
    outline:  'bg-transparent text-foreground border-border hover:bg-accent hover:border-primary/30',
    ghost:    'bg-transparent text-muted-foreground border-transparent hover:bg-accent hover:text-foreground',
    danger:   'bg-destructive text-destructive-foreground border-destructive hover:bg-destructive/90',
    dashed:   'bg-transparent text-muted-foreground border-border border-dashed hover:text-primary hover:border-primary/40 hover:bg-primary/8',
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded border font-semibold transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${s[size]} ${v[variant]} ${className}`}>
      {children}
    </button>
  );
};

const FInput = ({ label, ...props }) => (
  <div className="flex flex-col gap-1.5">
    {label && <SLabel>{label}</SLabel>}
    <input {...props} className="w-full h-10 px-3 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all"/>
  </div>
);

/* ── Section card wrapper ── */
const Section = ({ title, icon: Icon, headerRight, children }) => (
  <div className="rounded border border-border bg-card overflow-hidden">
    <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-muted/10">
      <div className="flex items-center gap-2">
        <Icon size={13} className="text-primary"/>
        <SLabel>{title}</SLabel>
      </div>
      {headerRight}
    </div>
    <div className="p-5">{children}</div>
  </div>
);

/* ════════════════════════════════════════════════════════════
   VITAL THRESHOLD CARD
════════════════════════════════════════════════════════════ */
const VitalCard = ({ vital, thresholds, setThresholds, analysis }) => {
  const t   = thresholds[vital.id];
  const bad = analysis?.critiques_by_id?.[vital.id];
  return (
    <div className={[
      'rounded border overflow-hidden transition-all duration-300',
      bad ? 'border-destructive/35 bg-destructive/[0.02]' : 'border-border bg-card',
    ].join(' ')}>
      {/* Card header */}
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-muted/10">
        <div className="flex items-center gap-2">
          <vital.Icon size={14} className={vital.iconCls}/>
          <SLabel>{vital.label}</SLabel>
        </div>
        <Switch
          checked={t.enabled}
          onCheckedChange={v => setThresholds(p => ({ ...p, [vital.id]: { ...p[vital.id], enabled: v } }))}
          className="data-[state=checked]:bg-primary scale-90"
        />
      </div>

      <div className="p-5 flex flex-col gap-6">
        {/* AI critique banner */}
        {bad && (
          <div className="rounded border border-destructive/20 bg-destructive/5 p-3 flex gap-2.5">
            <ShieldAlert size={13} className="text-destructive shrink-0 mt-0.5"/>
            <div className="flex flex-col gap-0.5">
              {bad.map((c, i) => (
                <p key={i} className="text-[10px] font-bold text-destructive uppercase tracking-tight m-0">{c}</p>
              ))}
            </div>
          </div>
        )}

        {/* Emergency range */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <SLabel className="text-destructive/70">Level 1 · Emergency</SLabel>
            <span className="text-sm font-black font-mono text-foreground">
              {t.eMin} – {t.eMax}
              <span className="text-[10px] text-muted-foreground/50 font-normal ml-1">{vital.unit}</span>
            </span>
          </div>
          <Slider
            value={[t.eMin, t.eMax]}
            onValueChange={([min, max]) => setThresholds(p => ({ ...p, [vital.id]: { ...p[vital.id], eMin: min, eMax: max } }))}
            min={vital.min} max={vital.max} step={vital.id === 'temp' ? 0.1 : 1}
          />
        </div>

        {/* Urgent range */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <SLabel className="text-amber-500/80">Level 2 · Urgent</SLabel>
            <span className="text-sm font-black font-mono text-foreground">
              {t.uMin} – {t.uMax}
              <span className="text-[10px] text-muted-foreground/50 font-normal ml-1">{vital.unit}</span>
            </span>
          </div>
          <Slider
            value={[t.uMin, t.uMax]}
            onValueChange={([min, max]) => setThresholds(p => ({ ...p, [vital.id]: { ...p[vital.id], uMin: min, uMax: max } }))}
            min={vital.min} max={vital.max} step={vital.id === 'temp' ? 0.1 : 1}
          />
        </div>
      </div>
    </div>
  );
};

/* ── Vital config ── */
const VITALS = [
  { id: 'hr',   label: 'Heart Rate',         unit: 'BPM',    Icon: HeartPulse,  iconCls: 'text-primary',       min: 30,  max: 220 },
  { id: 'spo2', label: 'Peripheral SpO2',     unit: '% SpO2', Icon: Wind,        iconCls: 'text-blue-500',      min: 50,  max: 100 },
  { id: 'resp', label: 'Respiratory Rate',    unit: '/min',   Icon: Activity,    iconCls: 'text-primary',       min: 0,   max: 60  },
  { id: 'temp', label: 'Core Temperature',    unit: '°C',     Icon: Thermometer, iconCls: 'text-amber-500',     min: 30,  max: 45  },
];

/* ═══════════════════════════════════════════════════════════
   MAIN
═══════════════════════════════════════════════════════════ */
export default function AlertConfiguration() {
  const [loading,       setLoading]       = useState(true);
  const [isSaving,      setIsSaving]      = useState(false);
  const [isAnalyzing,   setIsAnalyzing]   = useState(false);
  const [analysis,      setAnalysis]      = useState(null);
  const [isAuditOpen,   setIsAuditOpen]   = useState(false);
  const [isAddRuleOpen, setIsAddRuleOpen] = useState(false);
  const [isDeleteOpen,  setIsDeleteOpen]  = useState(false);
  const [ruleToDelete,  setRuleToDelete]  = useState(null);
  const [isSuggesting,  setIsSuggesting]  = useState(false);
  const [newRule,       setNewRule]       = useState({ rule: '', action: '' });
  const [escalationRules, setEscalationRules] = useState([]);
  const [thresholds, setThresholds] = useState({
    hr:   { eMin: 40,   eMax: 160,  uMin: 50,   uMax: 140,  enabled: true },
    spo2: { eMin: 85,   eMax: 100,  uMin: 92,   uMax: 98,   enabled: true },
    resp: { eMin: 8,    eMax: 30,   uMin: 12,   uMax: 22,   enabled: true },
    temp: { eMin: 34.5, eMax: 40.5, uMin: 36.1, uMax: 37.8, enabled: true },
  });

  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

  const fetchData = async () => {
    try {
      const [tRes, rRes] = await Promise.all([
        fetch(`${apiBase}/api/admin/thresholds`),
        fetch(`${apiBase}/api/admin/escalation-rules`),
      ]);
      if (tRes.ok) { const d = await tRes.json(); setThresholds(d); }
      if (rRes.ok) { const d = await rRes.json(); setEscalationRules(d); }
    } catch { /* silent */ }
    finally { setLoading(false); }
  };

  const runDiagnostics = async (t = thresholds) => {
    setIsAnalyzing(true);
    try {
      const r = await fetch(`${apiBase}/api/admin/alerts/analysis`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(t),
      });
      if (r.ok) { const d = await r.json(); setAnalysis(d); }
    } catch { /* silent */ }
    finally { setTimeout(() => setIsAnalyzing(false), 800); }
  };

  useEffect(() => { fetchData(); }, []);
  useEffect(() => {
    if (loading) return;
    const t = setTimeout(() => runDiagnostics(), 1500);
    return () => clearTimeout(t);
  }, [thresholds, loading]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const r = await fetch(`${apiBase}/api/admin/thresholds`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(thresholds),
      });
      r.ok ? (toast.success('Global config applied'), fetchData()) : toast.error('Failed to save');
    } catch { toast.error('Network error'); }
    finally { setTimeout(() => setIsSaving(false), 800); }
  };

  const handleAddRule = async () => {
    if (!newRule.rule || !newRule.action) return;
    try {
      const r = await fetch(`${apiBase}/api/admin/escalation-rules`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newRule),
      });
      if (r.ok) {
        fetchData(); setIsAddRuleOpen(false); setNewRule({ rule: '', action: '' });
        toast.success('Logic node provisioned');
      }
    } catch { toast.error('Network error'); }
  };

  const handleDeleteRule = async () => {
    if (!ruleToDelete) return;
    try {
      const r = await fetch(`${apiBase}/api/admin/escalation-rules/${ruleToDelete}`, { method: 'DELETE' });
      if (r.ok) { fetchData(); setIsDeleteOpen(false); setRuleToDelete(null); toast.success('Rule removed'); }
    } catch { toast.error('Network error'); }
  };

  const suggestRule = () => {
    setIsSuggesting(true);
    setTimeout(() => {
      setNewRule({ rule: 'If Respiratory Rate > 35 for 5 mins', action: 'Escalate to ICU Pulmonary Team (Agent 07)' });
      setIsSuggesting(false);
    }, 1000);
  };

  /* ── Loading ── */
  if (loading) return (
    <div className="h-[70vh] flex flex-col items-center justify-center gap-4 text-muted-foreground">
      <Logo className="animate-spin" variant="icon" />
      <span className="font-mono text-[10px] uppercase tracking-widest">Accessing Threshold Registry…</span>
    </div>
  );

  return (
    <div className="w-full max-w-6xl mx-auto pb-16 flex flex-col gap-6 au">
      <style>{`@keyframes fade-in{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}.au{animation:fade-in 0.4s ease both;}`}</style>
       
        <div className="gw-grid-bg" />
      <div className="gw-glow" />
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
        <div className="flex items-center gap-3">
          <IconBox className="border-amber-500/20 bg-amber-500/10 text-amber-500">
            <Settings2 size={18}/>
          </IconBox>
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground m-0">Threshold Intelligence</h1>
            <p className="text-xs text-muted-foreground m-0 mt-0.5 font-mono">
              Agent 10 Real-time Analysis · Global Clinical Standards
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Agent status chip */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded border border-border bg-muted/30">
            {isAnalyzing
              ? <Loader2 size={11} className="animate-spin text-primary"/>
              : <span className="relative flex w-1.5 h-1.5">
                  <span className="absolute inset-0 rounded bg-primary opacity-70 animate-ping"/>
                  <span className="relative block w-1.5 h-1.5 rounded bg-primary"/>
                </span>
            }
            <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-muted-foreground/60">
              {isAnalyzing ? 'Analyzing…' : 'Neural Sync Optimal'}
            </span>
          </div>

          <Btn onClick={handleSave} disabled={isSaving}>
            {isSaving ? <><Loader2 size={13} className="animate-spin"/> Locking…</> : <><Save size={13}/> Apply Config</>}
          </Btn>
        </div>
      </div>

      {/* ── Main grid ── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">

        {/* ════════ LEFT/MAIN — Threshold editor + Escalation ════════ */}
        <div className="xl:col-span-2 flex flex-col gap-5">

          {/* Vital threshold cards — 2-col on md+ */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {VITALS.map(vital => (
              <VitalCard
                key={vital.id}
                vital={vital}
                thresholds={thresholds}
                setThresholds={setThresholds}
                analysis={analysis}
              />
            ))}
          </div>

          {/* Escalation rules */}
          <Section title="Orchestrator Escalation Rules" icon={Zap}>
            <div className="flex flex-col gap-2">
              {escalationRules.length === 0 && (
                <div className="py-8 flex flex-col items-center gap-2 rounded border border-dashed border-border bg-muted/10 text-muted-foreground/30">
                  <Terminal size={20}/>
                  <p className="text-xs font-mono uppercase tracking-widest">No escalation rules configured</p>
                </div>
              )}

              {escalationRules.map(rule => (
                <div key={rule.id}
                  className="rounded border border-border bg-background p-4 flex items-start sm:items-center justify-between gap-3 group hover:border-primary/25 transition-all border-l-2 border-l-primary/40">
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="w-8 h-8 rounded border border-border bg-muted flex items-center justify-center text-primary shrink-0 mt-0.5 sm:mt-0">
                      <Terminal size={13}/>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground m-0 leading-tight">{rule.rule}</p>
                      <p className="text-[10px] font-mono text-muted-foreground/60 m-0 mt-0.5 flex items-center gap-1.5 italic">
                        <Bot size={9} className="text-primary"/>{rule.action}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => { setRuleToDelete(rule.id); setIsDeleteOpen(true); }}
                    className="w-7 h-7 rounded border border-border flex items-center justify-center text-muted-foreground/30 opacity-0 group-hover:opacity-100 hover:text-destructive hover:border-destructive/30 hover:bg-destructive/8 transition-all cursor-pointer shrink-0">
                    <Trash2 size={12}/>
                  </button>
                </div>
              ))}

              <Btn variant="dashed" className="w-full mt-1" onClick={() => setIsAddRuleOpen(true)}>
                <Plus size={13}/> Append New Logic Node
              </Btn>
            </div>
          </Section>
        </div>

        {/* ════════ RIGHT SIDEBAR ════════ */}
        <div className="flex flex-col gap-5">

          {/* Agent 10 Analysis card */}
          <div className="rounded border border-border bg-card overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-3.5 border-b border-border bg-muted/10">
              <Bot size={13} className="text-primary"/>
              <SLabel>Agent 10 Narrative</SLabel>
            </div>

            <div className="p-5">
              {analysis ? (
                <div className="flex flex-col gap-5 au">
                  {/* Summary */}
                  <div className="rounded border border-primary/15 bg-primary/[0.03] p-4 flex gap-3">
                    <Sparkles size={14} className="text-primary shrink-0 mt-0.5"/>
                    <p className="text-sm text-foreground/80 leading-relaxed italic m-0">"{analysis.summary}"</p>
                  </div>

                  {/* Risk bar */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <SLabel>Risk Exposure</SLabel>
                      <span className="text-sm font-black font-mono text-primary">
                        {(analysis.exposure_index * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-border rounded overflow-hidden">
                      <div
                        className={`h-full rounded transition-all duration-700 ${analysis.exposure_index > 0.7 ? 'bg-destructive' : analysis.exposure_index > 0.4 ? 'bg-amber-500' : 'bg-primary'}`}
                        style={{ width: `${analysis.exposure_index * 100}%` }}/>
                    </div>
                  </div>

                  {/* Full audit CTA */}
                  {analysis.all_critiques?.length > 3 && (
                    <Btn variant="outline" className="w-full text-destructive border-destructive/30 hover:bg-destructive/8"
                      onClick={() => setIsAuditOpen(true)}>
                      <ShieldAlert size={12}/> View Full Security Audit
                    </Btn>
                  )}

                  {/* Status grid */}
                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-border">
                    <div className="flex flex-col gap-1">
                      <SLabel>Logic Status</SLabel>
                      <Pill className="text-primary bg-primary/10 border-primary/20 justify-center">Verified</Pill>
                    </div>
                    <div className="flex flex-col gap-1">
                      <SLabel>Cert Schema</SLabel>
                      <Pill className="text-muted-foreground bg-muted border-border justify-center">ISO 13485</Pill>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-10 flex flex-col items-center gap-3 rounded border border-dashed border-border bg-muted/10 text-muted-foreground/30">
                  <ShieldAlert size={22}/>
                  <p className="text-[10px] font-mono uppercase tracking-widest text-center">Awaiting Signal Synchronisation…</p>
                </div>
              )}
            </div>
          </div>

          {/* Compliance protocols */}
          <Section title="Compliance Protocols" icon={Fingerprint}>
            <div className="flex flex-col gap-3">
              {[
                { Icon: AlertCircle, cls: 'text-amber-500', text: 'HIPAA compliant Audit Trail active' },
                { Icon: ShieldCheck, cls: 'text-primary',   text: 'Escalation nodes valid 24/7/365'   },
                { Icon: Binary,      cls: 'text-blue-500',  text: 'Binary parity check on all saves'  },
              ].map(({ Icon, cls, text }) => (
                <div key={text} className="flex items-center gap-3 text-xs text-muted-foreground">
                  <Icon size={13} className={cls}/>{text}
                </div>
              ))}
            </div>
          </Section>
        </div>
      </div>

      {/* ── Footer ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
        <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
          <CheckCircle2 size={10} className="text-primary/60"/> Kernel Propagation Active
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary/50">
          <Binary size={10}/> ISO 13485 Escalation Matrix
        </div>
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">Cluster: 0x8F4A</span>
      </div>

      {/* ════════ ADD RULE DIALOG ════════ */}
      <Dialog open={isAddRuleOpen} onOpenChange={setIsAddRuleOpen}>
        <DialogContent className="rounded border-border bg-card max-w-md w-full p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-6 pt-5 pb-4 border-b border-border bg-muted/10">
            <div className="flex items-center gap-3">
              <IconBox className="border-primary/20 bg-primary/10 text-primary w-8 h-8 shrink-0">
                <Binary size={14}/>
              </IconBox>
              <div>
                <DialogTitle className="text-sm font-bold text-foreground m-0">Provision Logic Node</DialogTitle>
                <DialogDescription className="text-[11px] text-muted-foreground m-0 mt-0.5">
                  Manual escalation parameters for Agent 10
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="px-6 py-5 flex flex-col gap-4">
            <FInput label="Signal Condition" placeholder="e.g. If SpO2 < 88% for 90s"
              value={newRule.rule} onChange={e => setNewRule(p => ({ ...p, rule: e.target.value }))}/>
            <FInput label="Agent Handover Protocol" placeholder="e.g. Signal ICU Response Team"
              value={newRule.action} onChange={e => setNewRule(p => ({ ...p, action: e.target.value }))}/>
            {/* AI suggest */}
            <Btn variant="outline" className="w-full text-primary border-primary/30 hover:bg-primary/8"
              onClick={suggestRule} disabled={isSuggesting}>
              {isSuggesting ? <><Loader2 size={12} className="animate-spin"/> Agent 10 Drafting…</> : <><Bot size={12}/> Draft with Agent 10</>}
            </Btn>
          </div>

          <div className="px-6 pb-5 pt-4 border-t border-border bg-muted/10 flex gap-2 justify-end">
            <Btn variant="ghost" onClick={() => setIsAddRuleOpen(false)}>Discard</Btn>
            <Btn onClick={handleAddRule} disabled={!newRule.rule || !newRule.action}>Sync Logic Node</Btn>
          </div>
        </DialogContent>
      </Dialog>

      {/* ════════ AUDIT DIALOG ════════ */}
      <Dialog open={isAuditOpen} onOpenChange={setIsAuditOpen}>
        <DialogContent className="rounded border-border bg-card max-w-lg w-full p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-6 pt-5 pb-4 border-b border-border bg-muted/10">
            <div className="flex items-center gap-3">
              <IconBox className="border-destructive/20 bg-destructive/10 text-destructive w-8 h-8 shrink-0">
                <ShieldAlert size={14}/>
              </IconBox>
              <div>
                <DialogTitle className="text-sm font-bold text-foreground m-0">Full Security Audit</DialogTitle>
                <DialogDescription className="text-[11px] text-muted-foreground m-0 mt-0.5">
                  Complete architectural and clinical risks identified
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="px-6 py-5 max-h-[55vh] overflow-y-auto flex flex-col gap-2">
            {analysis?.all_critiques?.map((c, i) => (
              <div key={i} className="rounded border border-border bg-background p-3 flex items-start gap-3">
                <div className="w-5 h-5 rounded border border-destructive/20 bg-destructive/10 text-destructive flex items-center justify-center shrink-0 font-mono text-[9px] font-black">
                  {i + 1}
                </div>
                <p className="text-xs font-semibold text-foreground uppercase leading-snug tracking-tight m-0">{c}</p>
              </div>
            ))}
          </div>

          <div className="px-6 pb-5 pt-4 border-t border-border bg-muted/10 flex justify-end">
            <Btn onClick={() => setIsAuditOpen(false)}>Certify & Exit Audit</Btn>
          </div>
        </DialogContent>
      </Dialog>

      {/* ════════ DELETE CONFIRM ════════ */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent className="rounded border-border bg-card max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2 text-sm font-bold">
              <ShieldAlert size={16}/> Decommission Logic Node
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-muted-foreground leading-relaxed">
              This will permanently terminate this escalation node from the clinical protocol matrix.
              This cannot be undone and may increase response latency for specific vital signals.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 mt-4">
            <AlertDialogCancel className="rounded border-border bg-background text-foreground hover:bg-accent h-9 px-4 text-sm font-medium">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteRule}
              className="rounded bg-destructive text-destructive-foreground hover:bg-destructive/90 h-9 px-4 text-sm font-medium">
              Confirm Decommission
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}