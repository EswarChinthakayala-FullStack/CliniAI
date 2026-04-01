import React, { useState } from 'react';
import {
  Activity, HeartPulse, Thermometer, Wind, Droplets,
  History, Plus, Save, TrendingUp, TrendingDown, RefreshCcw,
  Loader2, CheckCircle2, AlertTriangle, ShieldAlert, X
} from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '../../components/ui/dialog';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { useVitals, submitVitals } from '../../hooks/useDashboardData';
import Logo from '../../components/Logo';

/* ═══════════════════════════════════════════════════════════
   VITALS & MONITORING
   Rules: only `rounded`, Tailwind + shadcn CSS vars
   Dialog from shadcn for new vitals entry
   Responsive: mobile-first stack → side-by-side on lg+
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
  const s = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-5 text-sm', lg: 'h-11 px-7 text-sm' };
  const v = {
    primary: 'bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:shadow-[0_0_0_3px_hsl(var(--primary)/0.2)]',
    outline: 'bg-transparent text-foreground border-border hover:bg-accent hover:border-primary/25',
    ghost:   'bg-transparent text-muted-foreground border-transparent hover:bg-accent hover:text-foreground',
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded border font-semibold transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${s[size]} ${v[variant]} ${className}`}>
      {children}
    </button>
  );
};

const FInput = ({ label, icon: Icon, unit, ...props }) => (
  <div className="flex flex-col gap-1.5">
    {label && (
      <div className="flex items-center gap-1.5">
        {Icon && <Icon size={11} className="text-primary/70"/>}
        <SLabel>{label}{unit && <span className="ml-1 opacity-40 normal-case font-normal tracking-normal">({unit})</span>}</SLabel>
      </div>
    )}
    <input {...props}
      className="w-full h-10 px-3 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/35 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all"/>
  </div>
);

/* ── NEWS2 score circle ── */
const ScoreCircle = ({ score, max = 20 }) => {
  const pct = Math.min(100, (score / max) * 100);
  const cls = score >= 7 ? 'text-destructive' : score >= 5 ? 'text-amber-500' : 'text-primary';
  const r = 36, circ = 2 * Math.PI * r;
  return (
    <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 80 80">
        <circle cx="40" cy="40" r={r} fill="none" stroke="currentColor" strokeWidth="4" className="text-muted-foreground/10"/>
        <circle cx="40" cy="40" r={r} fill="none" stroke="currentColor" strokeWidth="4"
          strokeDasharray={`${(pct / 100) * circ} ${circ}`}
          strokeLinecap="round" className={cls}/>
      </svg>
      <div className={`absolute inset-0 flex flex-col items-center justify-center ${cls}`}>
        <span className="text-xl font-black leading-none">{score}</span>
        <span className="text-[9px] font-mono font-bold opacity-50 uppercase mt-0.5">NEWS2</span>
      </div>
    </div>
  );
};

/* ── Status colour ── */
const statusCls = (s) => {
  if (s === 'CRITICAL' || s === 'HIGH_RISK') return 'text-destructive border-destructive/25 bg-destructive/5';
  if (s === 'MONITOR'  || s === 'ELEVATED' || s === 'WARNING') return 'text-amber-500 border-amber-500/25 bg-amber-500/5';
  return 'text-primary border-primary/25 bg-primary/5';
};

/* ── AI narrative renderer ── */
const renderNarrative = (text) => {
  if (!text || text.includes('No recent vital analysis')) {
    return (
      <div className="flex items-center justify-center py-10 text-muted-foreground/30">
        <p className="text-xs font-mono uppercase tracking-widest text-center">No clinical analysis generated for this session.</p>
      </div>
    );
  }
  const cleaned = text.replace(/<\/?[sS]>|<\/?[prePRE]>|###?\s?/g, '').trim();
  return (
    <div className="flex flex-col gap-3 py-1">
      {cleaned.split('\n').map((line, idx) => {
        if (!line.trim()) return null;
        const match = line.match(/^([A-Z][A-Z\s]+):\s*(.*)/);
        if (match) {
          return (
            <div key={idx} className="border-l-2 border-primary/25 pl-3 py-0.5">
              <span className="text-[10px] font-black font-mono text-primary/70 tracking-widest uppercase block mb-0.5">{match[1]}</span>
              <span className="text-sm font-medium leading-relaxed text-foreground/90">{match[2]}</span>
            </div>
          );
        }
        return <p key={idx} className="text-xs text-muted-foreground/70 pl-3 leading-relaxed">{line}</p>;
      })}
    </div>
  );
};

/* ── Vital metric card (for the mobile summary strip) ── */
const MetricChip = ({ icon: Icon, label, value, unit, alert }) => (
  <div className={`flex-1 min-w-[100px] rounded border px-3 py-2.5 flex flex-col gap-1 ${alert ? 'border-destructive/25 bg-destructive/5' : 'border-border bg-card'}`}>
    <div className="flex items-center gap-1.5">
      <Icon size={11} className={alert ? 'text-destructive' : 'text-primary'}/>
      <SLabel>{label}</SLabel>
    </div>
    <div className="flex items-end gap-1">
      <span className={`text-lg font-black leading-none ${alert ? 'text-destructive' : 'text-foreground'}`}>{value || '--'}</span>
      {unit && <span className="text-[10px] font-mono text-muted-foreground/50 mb-0.5">{unit}</span>}
    </div>
  </div>
);

/* ═══════════════════════════════════════════════════════════
   MAIN
═══════════════════════════════════════════════════════════ */
const EMPTY_FORM = {
  heart_rate: '', systolic_bp: '', diastolic_bp: '', spo2: '',
  temperature: '', respiratory_rate: '', glucose: '',
};

export default function Vitals() {
  const { data, loading, error, refresh } = useVitals();
  const [dialogOpen,   setDialogOpen]   = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData,     setFormData]     = useState(EMPTY_FORM);

  const handleChange = (e) => setFormData(p => ({ ...p, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await submitVitals(formData);
      toast.success('Vitals recorded. Agent 03 is analysing your health trend.');
      setDialogOpen(false);
      setFormData(EMPTY_FORM);
      refresh();
    } catch (err) {
      toast.error(err.message || 'Failed to record vitals');
    } finally { setIsSubmitting(false); }
  };

  /* Loading */
  if (loading && !data?.readings?.length) return (
    <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-muted-foreground">
      <Logo className="animate-spin" variant="icon"/>
      <span className="font-mono text-[11px] uppercase tracking-[0.15em]">Calibrating Monitoring Stream…</span>
    </div>
  );

  const latest    = data?.readings?.[0];
  const news2     = latest?.news2_score ?? data?.alerts?.news2_score ?? 0;
  const rawStatus = latest?.status || data?.alerts?.status || 'STABLE';
  const status    = ['clear', 'Normal', 'STABLE'].includes(rawStatus) ? 'STABLE' : rawStatus;

  return (
    <div className="w-full max-w-6xl mx-auto pb-16 flex flex-col gap-6 au">
      <style>{`
        @keyframes fade-in { from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);} }
        .au { animation: fade-in 0.4s ease both; }
      `}</style>

     <div className="gw-grid-bg" />
      <div className="gw-glow" />
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
        <div className="flex items-center gap-3">
          <IconBox className="border-primary/20 bg-primary/10 text-primary">
            <Activity size={18}/>
          </IconBox>
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground m-0">Vitals & Monitoring</h1>
            <p className="text-xs text-muted-foreground m-0 mt-0.5">Real-time health telemetry · NEWS2 scoring</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Btn variant="outline" size="sm" onClick={refresh}>
            <RefreshCcw size={12}/> Sync
          </Btn>
          <Btn size="sm" onClick={() => setDialogOpen(true)}>
            <Plus size={14}/> Record Vitals
          </Btn>
        </div>
      </div>

      {/* ── Status + latest metrics (always visible, mobile strip) ── */}
      <div className="flex flex-col gap-3">
        {/* Status bar */}
        <div className={`rounded border p-4 flex items-center justify-between gap-4 flex-wrap ${statusCls(status)}`}>
          <div>
            <SLabel>Current Status</SLabel>
            <h2 className="text-2xl font-black m-0 mt-1 leading-none">{status}</h2>
            <p className="text-[10px] font-mono opacity-60 uppercase tracking-widest mt-1">
              Last: {latest?.timestamp
                ? new Date(latest.timestamp).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                : 'No readings yet'}
            </p>
          </div>
          <ScoreCircle score={news2}/>
        </div>

        {/* Latest vitals as metric chips — responsive wrap */}
        {latest && (
          <div className="flex flex-wrap gap-2">
            <MetricChip icon={HeartPulse}  label="Heart Rate" value={latest.heart_rate || latest.hr} unit="bpm"/>
            <MetricChip icon={Activity}    label="Blood Pressure" value={`${latest.systolic_bp || latest.bp_sys || '--'}/${latest.diastolic_bp || latest.bp_dia || '--'}`} unit="mmHg"/>
            <MetricChip icon={Wind}        label="SpO2" value={latest.spo2 ? `${latest.spo2}%` : '--'} alert={latest.spo2 > 0 && latest.spo2 < 94}/>
            <MetricChip icon={Thermometer} label="Temp" value={latest.temperature} unit="°C"/>
            <MetricChip icon={TrendingUp}  label="Resp. Rate" value={latest.respiratory_rate || latest.rr} unit="/min"/>
            <MetricChip icon={Droplets}    label="Glucose" value={latest.glucose} unit="mg/dL"/>
          </div>
        )}
      </div>

      {/* ── Main grid — stacks on mobile, 3-col on lg ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Left — Alerts + AI Handover */}
        <div className="flex flex-col gap-5">

          {/* Active alerts */}
          <div className="rounded border border-border bg-card overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/20">
              <SLabel>Active Clinical Alerts</SLabel>
              {data?.alerts?.alert && (
                <Pill className="text-destructive bg-destructive/10 border-destructive/20">Alert</Pill>
              )}
            </div>
            <div className="p-4">
              {data?.alerts?.alert ? (
                <div className="rounded border border-destructive/20 bg-destructive/5 p-3 flex gap-3">
                  <ShieldAlert size={14} className="text-destructive shrink-0 mt-0.5"/>
                  <div>
                    <p className="text-xs font-bold text-destructive m-0 mb-1">Clinical Escalation Required</p>
                    <p className="text-[11px] text-muted-foreground leading-relaxed m-0">
                      {data.alerts.alert.event_details}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-6 gap-2 text-muted-foreground/30">
                  <CheckCircle2 size={20}/>
                  <p className="text-[10px] font-mono uppercase tracking-widest text-center">All parameters within safe limits</p>
                </div>
              )}
            </div>
          </div>

          {/* AI Clinical Handover */}
          <div className="rounded border border-primary/20 bg-card overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-primary/15 bg-primary/[0.03]">
              <div className="flex items-center gap-2">
                <TrendingUp size={13} className="text-primary"/>
                <SLabel>AI Clinical Handover</SLabel>
              </div>
              <Pill className="text-primary bg-primary/10 border-primary/20">Live</Pill>
            </div>
            <div className="p-4 max-h-80 lg:max-h-none overflow-y-auto">
              {renderNarrative(data?.summary)}
            </div>
            <div className="px-4 py-2 border-t border-border bg-muted/10">
              <p className="text-[9px] font-mono text-muted-foreground/40 uppercase tracking-wider">Agent 03 Monitoring System</p>
            </div>
          </div>
        </div>

        {/* Right — Telemetry history table */}
        <div className="lg:col-span-2">
          <div className="rounded border border-border bg-card overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/10">
              <div className="flex items-center gap-2">
                <History size={13} className="text-primary"/>
                <SLabel>Telemetry History</SLabel>
              </div>
              <Pill className="text-primary bg-primary/8 border-primary/15">
                {data?.readings?.length || 0} readings
              </Pill>
            </div>

            {/* Scrollable table wrapper */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left min-w-[540px]">
                <thead>
                  <tr className="border-b border-border bg-muted/5">
                    {['Time', 'BPM', 'BP (mmHg)', 'SpO2', 'RR', 'Glu', 'Trend'].map((h, i) => (
                      <th key={h} className={`px-4 py-3 text-[10px] font-black font-mono uppercase text-muted-foreground/45 ${i > 0 ? 'text-center' : ''} ${i === 6 ? 'text-right' : ''}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data?.readings?.map((r, i) => {
                    const ts = new Date(r.timestamp || r.measured_at);
                    const hr     = r.heart_rate    || r.hr;
                    const prevHr = data.readings[i+1] ? (data.readings[i+1].heart_rate || data.readings[i+1].hr) : null;
                    const spo2Low = (r.spo2 > 0) && (r.spo2 < 94);
                    return (
                      <tr key={i} className="group hover:bg-muted/10 transition-colors">
                        {/* Timestamp */}
                        <td className="px-4 py-3 align-middle">
                          <p className="text-xs font-bold text-foreground m-0 leading-tight">
                            {ts.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                          </p>
                          <p className="text-[10px] font-mono text-muted-foreground/60 m-0">
                            {ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </td>
                        {/* BPM */}
                        <td className="px-4 py-3 align-middle text-center">
                          <span className="text-sm font-black text-foreground">{hr || '--'}</span>
                        </td>
                        {/* BP */}
                        <td className="px-4 py-3 align-middle text-center">
                          <span className="text-sm font-black text-foreground">
                            {(r.systolic_bp || r.bp_sys) || '--'}/{(r.diastolic_bp || r.bp_dia) || '--'}
                          </span>
                        </td>
                        {/* SpO2 */}
                        <td className="px-4 py-3 align-middle text-center">
                          <div className="flex flex-col items-center">
                            <span className={`text-sm font-black ${spo2Low ? 'text-destructive' : 'text-foreground'}`}>
                              {r.spo2 ? `${r.spo2}%` : '--'}
                            </span>
                            {spo2Low && <AlertTriangle size={10} className="text-destructive mt-0.5"/>}
                          </div>
                        </td>
                        {/* RR */}
                        <td className="px-4 py-3 align-middle text-center">
                          <span className="text-sm font-black text-foreground">{r.respiratory_rate || r.rr || '--'}</span>
                        </td>
                        {/* Glucose */}
                        <td className="px-4 py-3 align-middle text-center">
                          <span className="text-sm font-black text-foreground">{r.glucose || '--'}</span>
                        </td>
                        {/* Trend arrow */}
                        <td className="px-4 py-3 align-middle text-right">
                          {prevHr != null && (
                            hr > prevHr
                              ? <TrendingUp  size={14} className="text-destructive inline"/>
                              : <TrendingDown size={14} className="text-primary inline"/>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {!data?.readings?.length && (
                    <tr>
                      <td colSpan="7" className="py-20 text-center text-muted-foreground/30 font-mono text-[10px] uppercase tracking-widest">
                        No telemetry history found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* ════════ RECORD VITALS DIALOG (shadcn) ════════ */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="rounded border-border bg-card max-w-lg w-full p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-6 pt-5 pb-4 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded border border-primary/20 bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Activity size={14}/>
              </div>
              <div>
                <DialogTitle className="text-sm font-bold text-foreground m-0 leading-tight">
                  Record Self-Vitals
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground m-0 mt-0.5">
                  Submitted to Agent 03 for NEWS2 analysis
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSubmit}>
            <div className="px-5 sm:px-6 py-5 flex flex-col sm:grid sm:grid-cols-2 gap-5 max-h-[70vh] overflow-y-auto overflow-x-hidden">

              <div className="sm:col-span-1">
                <FInput label="Heart Rate" icon={HeartPulse} unit="BPM"
                  name="heart_rate" type="number" step="1" required
                  placeholder="e.g. 72" value={formData.heart_rate} onChange={handleChange}/>
              </div>

              {/* BP — two fields side by side */}
              <div className="flex flex-col gap-1.5 sm:col-span-1">
                <div className="flex items-center gap-1.5 min-h-[14px]">
                  <Activity size={11} className="text-primary/70"/>
                  <SLabel>Blood Pressure <span className="opacity-40 font-normal normal-case tracking-normal">(mmHg)</span></SLabel>
                </div>
                <div className="flex items-center gap-2">
                  <input name="systolic_bp" type="number" step="1" required placeholder="120" value={formData.systolic_bp} onChange={handleChange}
                    className="flex-1 w-full h-10 px-3 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/35 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all"/>
                  <span className="text-muted-foreground/50 font-bold text-sm shrink-0">/</span>
                  <input name="diastolic_bp" type="number" step="1" required placeholder="80" value={formData.diastolic_bp} onChange={handleChange}
                    className="flex-1 w-full h-10 px-3 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/35 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all"/>
                </div>
              </div>

              <div className="sm:col-span-1">
                <FInput label="O2 Saturation" icon={Wind} unit="%"
                  name="spo2" type="number" step="0.1" required
                  placeholder="e.g. 98.0" value={formData.spo2} onChange={handleChange}/>
              </div>

              <div className="sm:col-span-1">
                <FInput label="Temperature" icon={Thermometer} unit="°C"
                  name="temperature" type="number" step="0.1" required
                  placeholder="e.g. 36.6" value={formData.temperature} onChange={handleChange}/>
              </div>

              <div className="sm:col-span-1">
                <FInput label="Respiratory Rate" icon={TrendingUp} unit="/min"
                  name="respiratory_rate" type="number" step="1" required
                  placeholder="e.g. 16" value={formData.respiratory_rate} onChange={handleChange}/>
              </div>

              <div className="sm:col-span-1">
                <FInput label="Glucose" icon={Droplets} unit="mg/dL"
                  name="glucose" type="number" step="1"
                  placeholder="e.g. 100" value={formData.glucose} onChange={handleChange}/>
              </div>
            </div>

            {/* Dialog footer */}
            <div className="px-6 py-4 border-t border-border bg-muted/10 flex items-center justify-between gap-3">
              <p className="text-[10px] font-mono text-muted-foreground/40 uppercase tracking-wider hidden sm:block">
                Agent 03 will compute your NEWS2 score
              </p>
              <div className="flex items-center gap-2 ml-auto">
                <Btn variant="outline" type="button" onClick={() => setDialogOpen(false)} disabled={isSubmitting}>
                  Cancel
                </Btn>
                <Btn type="submit" disabled={isSubmitting}>
                   {isSubmitting
                    ? <><Loader2 className="animate-spin" variant="icon" /> Analysing…</>
                     : <><Save size={13}/> Sync Records</>
                   }
                </Btn>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}