import React, { useState } from 'react';
import {
  Syringe, Clock, AlertCircle, CheckCircle2, RotateCcw,
  Calendar, Search, Stethoscope, HeartPulse, Info, Plus,
  ShieldAlert, ChevronLeft, ChevronRight, CalendarDays,
  Activity, Loader2, X
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select';
import { Calendar as DayPickerCalendar } from '../../components/ui/calendar';
import {
  format, addMonths, subMonths, startOfMonth, endOfMonth,
  startOfWeek, endOfWeek, eachDayOfInterval, isSameMonth, isSameDay
} from 'date-fns';
import { useAuth } from '../../context/AuthContext';
import { toast } from 'sonner';
import Logo from '../../components/Logo';

/* ═══════════════════════════════════════════════════════════
   MEDICATIONS
   Rules: only `rounded`, Tailwind + shadcn CSS vars
   Responsive: mobile-first, tablet-aware, desktop full
═══════════════════════════════════════════════════════════ */

/* ── Shared atoms ── */
const SLabel = ({ children, pulse = false }) => (
  <div className="flex items-center gap-2">
    {pulse && (
      <span className="w-1.5 h-1.5 rounded bg-primary"
        style={{ animation: 'ping-dot 1.6s ease-in-out infinite' }}/>
    )}
    <p className="text-[10px] font-black font-mono uppercase tracking-[0.12em] text-muted-foreground/50 m-0">
      {children}
    </p>
  </div>
);

const Pill = ({ children, className = '' }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold font-mono uppercase tracking-wider ${className}`}>
    {children}
  </span>
);

const IconBox = ({ children, className = '' }) => (
  <div className={`w-10 h-10 shrink-0 flex items-center justify-center rounded border ${className}`}>
    {children}
  </div>
);

/* ── Input / Select / Textarea ── */
const FInput = ({ label, ...props }) => (
  <div className="flex flex-col gap-1.5">
    {label && <label className="text-[10px] font-bold font-mono uppercase tracking-wider text-muted-foreground/50">{label}</label>}
    <input {...props} className="w-full h-10 px-3 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/35 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all"/>
  </div>
);

const FSelect = ({ label, value, onChange, options }) => (
  <div className="flex flex-col gap-1.5">
    {label && <label className="text-[10px] font-bold font-mono uppercase tracking-wider text-muted-foreground/50">{label}</label>}
    <Select value={value} onValueChange={val => onChange({ target: { value: val } })}>
      <SelectTrigger className="w-full h-10 px-3 rounded border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all cursor-pointer">
        <SelectValue placeholder="Select route" />
      </SelectTrigger>
      <SelectContent className="bg-card border border-border rounded shadow-xl">
        {options.map(o => (
          <SelectItem key={o} value={o} className="text-sm font-medium hover:bg-primary/5 cursor-pointer">
            {o}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
);

const DatePickerBtn = ({ label, value, onSelect, disabled }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label className="text-[10px] font-bold font-mono uppercase tracking-wider text-muted-foreground/50">{label}</label>}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button 
            type="button"
            className="w-full h-10 px-3 rounded border border-border bg-background text-sm text-left flex items-center gap-2 hover:border-primary/50 hover:bg-accent transition-all cursor-pointer"
          >
            <CalendarDays size={13} className="text-muted-foreground/50 shrink-0"/>
            <span className={value ? 'text-foreground' : 'text-muted-foreground/35'}>
              {value ? format(value, 'dd MMM yyyy') : 'Pick a date'}
            </span>
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0 rounded border border-border bg-card" align="start">
          <DayPickerCalendar 
            mode="single" 
            selected={value} 
            onSelect={(d) => {
              onSelect(d);
              setOpen(false);
            }} 
            disabled={disabled} 
            initialFocus
          />
        </PopoverContent>
      </Popover>
    </div>
  );
};

/* ── Primary / Outline / Ghost button ── */
const Btn = ({ variant = 'primary', size = 'md', children, onClick, disabled, type = 'button', className = '' }) => {
  const s = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-5 text-sm', lg: 'h-11 px-7 text-sm' };
  const v = {
    primary: 'bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:shadow-[0_0_0_3px_hsl(var(--primary)/0.2)]',
    outline: 'bg-transparent text-foreground border-border hover:bg-accent hover:border-primary/30',
    ghost:   'bg-transparent text-muted-foreground border-transparent hover:bg-accent hover:text-foreground',
    danger:  'bg-destructive text-destructive-foreground border-destructive hover:bg-destructive/90',
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded border font-semibold transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${s[size]} ${v[variant]} ${className}`}>
      {children}
    </button>
  );
};

const ROUTES = ['Oral', 'Topical', 'Injection', 'Inhalation', 'Other'];

/* ═══════════════════════════════════════════════════════════
   MAIN
═══════════════════════════════════════════════════════════ */
export default function Medications() {
  const { token, user } = useAuth();
  const [data,      setData]      = useState(null);
  const [loading,   setLoading]   = useState(true);
  const [checked,   setChecked]   = useState({});
  const [submitting,setSubmitting]= useState(false);
  const [showAdd,   setShowAdd]   = useState(false);
  const [showCal,   setShowCal]   = useState(false);
  const [showSearch,setShowSearch]= useState(false);
  const [query,     setQuery]     = useState('');
  const [viewMonth, setViewMonth] = useState(new Date());
  const [history,   setHistory]   = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [newMed,    setNewMed]    = useState({
    drug_name: '', dosage: '', frequency: '', drug_code: '',
    route: 'Oral', start_date: null, end_date: null, refill_due_date: null, notes: '',
  });

  const fetchMedications = React.useCallback(() => {
    if (!token || !user?.patient_id) return;
    const name = encodeURIComponent(user?.name || '');
    fetch(`http://localhost:5000/api/medications/${user.patient_id}?patient_name=${name}`, { 
      headers: { Authorization: `Bearer ${token}` } 
    })
      .then(r => r.json())
      .then(json => {
        setData(json);
        const init = {};
        json.medications?.forEach(m => { if (m.is_taken_today) init[m.id] = true; });
        setChecked(init);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [token, user?.patient_id, user?.name]);

  React.useEffect(() => {
    fetchMedications();
    const interval = setInterval(fetchMedications, 30000); // 30s
    return () => clearInterval(interval);
  }, [fetchMedications]);

  const handleLogDose = async (medId, drugCode) => {
    if (checked[medId] || submitting) return;
    setSubmitting(true);
    try {
      const r = await fetch('http://localhost:5000/api/patients/medications/log', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ drug_code: drugCode, status: 'Taken' }),
      });
      if (r.ok) {
        setChecked(prev => ({ ...prev, [medId]: true }));
        toast.success('Dose logged');
        setTimeout(fetchMedications, 500);
      } else toast.error('Failed to log dose');
    } catch { toast.error('Network error'); }
    finally { setSubmitting(false); }
  };

  const handleRefill = async (drugName) => {
    const tid = toast.loading(`Sending refill request for ${drugName}…`);
    try {
      const r = await fetch('http://localhost:5000/api/patients/medications/refill', {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ drug_name: drugName }),
      });
      r.ok ? toast.success(`Refill requested for ${drugName}`, { id: tid }) : toast.error('Failed', { id: tid });
    } catch { toast.error('Network error', { id: tid }); }
  };

  const fetchRefillHistory = async () => {
    setShowHistory(true);
    try {
      const r = await fetch('http://localhost:5000/api/patients/medications/refill/history', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (r.ok) {
        const json = await r.json();
        setHistory(json);
      }
    } catch (err) {
      console.error("Failed to fetch history", err);
    }
  };

  const handleAddMed = async (e) => {
    e.preventDefault();
    if (!newMed.drug_name) return toast.error('Drug name is required');
    setSubmitting(true);
    try {
      const payload = {
        ...newMed,
        start_date:      newMed.start_date      ? format(newMed.start_date,      'yyyy-MM-dd') : null,
        end_date:        newMed.end_date        ? format(newMed.end_date,        'yyyy-MM-dd') : null,
        refill_due_date: newMed.refill_due_date ? format(newMed.refill_due_date, 'yyyy-MM-dd') : null,
      };
      const r = await fetch('http://localhost:5000/api/patients/medications/add', {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (r.ok) {
        toast.success(`${newMed.drug_name} added`);
        setShowAdd(false);
        setNewMed({ drug_name:'', dosage:'', frequency:'', drug_code:'', route:'Oral', start_date:null, end_date:null, refill_due_date:null, notes:'' });
        setTimeout(fetchMedications, 300);
      } else toast.error('Failed to add medication');
    } catch { toast.error('Network error'); }
    finally { setSubmitting(false); }
  };

  if (loading) return (
    <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-muted-foreground">
      <Logo variant="icon" className="animate-spin"/>
      <span className="font-mono text-[11px] uppercase tracking-[0.15em]">Syncing Pharmacopeia…</span>
    </div>
  );

  const allMeds    = data?.medications || [];
  const compliance = data?.adherence_metadata?.score  ?? 0;
  const streak     = data?.adherence_metadata?.streak ?? 0;
  const missed     = data?.adherence_metadata?.missed ?? 0;
  const medications = allMeds.filter(m => !query || (m.name || '').toLowerCase().includes(query.toLowerCase()));
  const checkedCount = Object.values(checked).filter(Boolean).length;

  /* calendar days */
  const calDays = eachDayOfInterval({
    start: startOfWeek(startOfMonth(viewMonth)),
    end:   endOfWeek(endOfMonth(viewMonth)),
  });

  return (
    <div className="w-full max-w-6xl mx-auto pb-16 flex flex-col gap-6">
      <style>{`
        @keyframes ping-dot { 0%,100%{transform:scale(1);opacity:.65;} 50%{transform:scale(2.2);opacity:0;} }
        @keyframes fade-in  { from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);} }
        .au { animation: fade-in 0.4s ease both; }
      `}</style>
      <div className="gw-grid-bg" />
      <div className="gw-glow" />

      {/* ── Page header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
        <div className="flex items-center gap-3">
          <IconBox className="border-primary/20 bg-primary/10 text-primary">
            <HeartPulse size={18}/>
          </IconBox>
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground m-0">Medications</h1>
            <p className="text-xs text-muted-foreground m-0 mt-0.5">Track prescriptions and manage adherence</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Btn variant={showAdd ? 'outline' : 'outline'} size="sm" onClick={() => setShowAdd(v => !v)}>
            {showAdd ? <><X size={12}/> Cancel</> : <><Plus size={12}/> Add Medication</>}
          </Btn>
          <Btn variant="outline" size="sm" onClick={fetchRefillHistory}>
            <RotateCcw size={12}/> Refill History
          </Btn>
        </div>
      </div>

      {/* ── Refill History Dialog ── */}
      <Dialog open={showHistory} onOpenChange={setShowHistory}>
        <DialogContent className="rounded border border-border bg-card max-w-lg">
          <DialogHeader className="border-b border-border pb-4">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <RotateCcw size={16} className="text-primary"/>
              Refill Status History
            </DialogTitle>
          </DialogHeader>
          <div className="py-4 flex flex-col gap-3 max-h-[400px] overflow-y-auto">
            {!history ? (
              <div className="flex flex-col items-center py-10 gap-2 opacity-50">
                <Loader2 size={24} className="animate-spin text-primary"/>
                <p className="text-[11px] font-mono uppercase tracking-wider">Retrieving Logs…</p>
              </div>
            ) : history.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-10">No refill requests found.</p>
            ) : (
              history.map(h => (
                <div key={h.id} className="p-3 rounded border border-border bg-muted/20 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-foreground">{h.drug_name}</p>
                    <Pill className={
                        h.status === 'approved' ? 'text-primary bg-primary/10 border-primary/20' :
                        h.status === 'pending'  ? 'text-amber-500 bg-amber-500/10 border-amber-500/20' :
                                                   'text-red-500 bg-red-500/10 border-red-500/20'
                    }>
                        {h.status}
                    </Pill>
                  </div>
                  <div className="flex items-center gap-4 text-[10px] font-mono text-muted-foreground/60 uppercase">
                    <span className="flex items-center gap-1"><Clock size={10}/> {format(new Date(h.requested_at), 'dd MMM HH:mm')}</span>
                    {h.processed_at && <span className="text-primary/70">Processed: {format(new Date(h.processed_at), 'dd MMM')}</span>}
                  </div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Add medication form ── */}
      {showAdd && (
        <div className="rounded border border-border bg-card p-5 flex flex-col gap-5 au shadow-sm">
          <div className="flex items-center gap-2">
            <IconBox className="border-primary/20 bg-primary/10 text-primary w-8 h-8">
              <Syringe size={14}/>
            </IconBox>
            <p className="text-sm font-bold text-foreground">Manual Medication Entry</p>
          </div>
          <form onSubmit={handleAddMed} className="flex flex-col gap-5">
            {/* Row 1 — Drug name, code, route */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FInput label="Drug Name *" required placeholder="e.g. Vitamin D3"
                value={newMed.drug_name} onChange={e => setNewMed({ ...newMed, drug_name: e.target.value })}/>
              <FInput label="Drug Code (Optional)" placeholder="e.g. VITD3"
                value={newMed.drug_code} onChange={e => setNewMed({ ...newMed, drug_code: e.target.value })}/>
              <FSelect label="Route" value={ROUTES.includes(newMed.route) ? newMed.route : 'Other'} options={ROUTES}
                onChange={e => setNewMed({ ...newMed, route: e.target.value === 'Other' ? '' : e.target.value })}/>
              {(!ROUTES.includes(newMed.route) || newMed.route === 'Other') && (
                <div className="sm:col-span-3">
                  <FInput label="Custom Route Specification" placeholder="Specify route (e.g. Sublingual)"
                    value={newMed.route === 'Other' ? '' : newMed.route} 
                    onChange={e => setNewMed({ ...newMed, route: e.target.value })}/>
                </div>
              )}
            </div>
            {/* Row 2 — Dosage, frequency, notes */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FInput label="Dosage" placeholder="e.g. 2000 IU"
                value={newMed.dosage} onChange={e => setNewMed({ ...newMed, dosage: e.target.value })}/>
              <FInput label="Frequency" placeholder="e.g. Once Daily"
                value={newMed.frequency} onChange={e => setNewMed({ ...newMed, frequency: e.target.value })}/>
              <FInput label="Notes" placeholder="e.g. Take with food"
                value={newMed.notes} onChange={e => setNewMed({ ...newMed, notes: e.target.value })}/>
            </div>
            {/* Row 3 — Dates */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <DatePickerBtn label="Start Date" value={newMed.start_date}
                onSelect={d => setNewMed({ ...newMed, start_date: d })}
                disabled={date => date < new Date().setHours(0,0,0,0)}/>
              <DatePickerBtn label="End Date" value={newMed.end_date}
                onSelect={d => setNewMed({ ...newMed, end_date: d })}
                disabled={date => date < (newMed.start_date || new Date().setHours(0,0,0,0))}/>
              <DatePickerBtn label="Refill Due Date" value={newMed.refill_due_date}
                onSelect={d => setNewMed({ ...newMed, refill_due_date: d })}
                disabled={date => date < new Date().setHours(0,0,0,0)}/>
            </div>
            <div className="flex justify-end">
              <Btn type="submit" disabled={submitting || !newMed.drug_name.trim()}>
                {submitting ? <><Loader2 size={13} className="animate-spin"/> Saving…</> : 'Create Prescription Record'}
              </Btn>
            </div>
          </form>
        </div>
      )}

      {/* ── Adherence card ── */}
      <div className="rounded border border-primary/20 bg-primary/[0.04] p-5 flex flex-col gap-5 au">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5">

          {/* Score + bar */}
          <div className="flex-1 flex flex-col gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Pill className={
                compliance >= 75 ? 'text-primary bg-primary/10 border-primary/25' :
                compliance >= 50 ? 'text-amber-500 bg-amber-500/10 border-amber-500/25' :
                                   'text-red-500 bg-red-500/10 border-red-500/25'
              }>
                Adherence · {data?.adherence_metadata?.tier || 'Calculating'}
              </Pill>
            </div>

            <div className="flex items-end gap-2">
              <span className="text-4xl font-black text-foreground leading-none tracking-tight">{compliance}</span>
              <span className="text-xl text-muted-foreground mb-0.5">%</span>
            </div>

            <p className="text-sm text-muted-foreground leading-relaxed m-0">
              {data?.patient_instructions ||
                `Great job${user?.name ? `, ${user.name.split(' ')[0]}` : ''}! Your consistency is on track. Follow the schedule from Pharm-Specialist Agent-07.`}
            </p>

            {/* Progress bar */}
            <div className="h-1.5 w-full bg-border rounded overflow-hidden">
              <div className="h-full bg-primary rounded transition-all duration-700"
                style={{ width: `${compliance}%` }}/>
            </div>

            {/* Drug alerts */}
            {data?.interaction_warnings?.length > 0 && (
              <div className="rounded border border-red-500/20 bg-red-500/5 p-3 flex gap-3 mt-1">
                <ShieldAlert size={13} className="text-red-500 shrink-0 mt-0.5"/>
                <div>
                  <p className="text-[10px] font-black font-mono uppercase tracking-wider text-red-500 m-0 mb-1.5">Safety Alerts</p>
                  <ul className="flex flex-col gap-1">
                    {data.interaction_warnings.map((w, i) => (
                      <li key={i} className="text-xs text-red-500/80 leading-snug">• {w}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>

          {/* Stats chips */}
          <div className="flex sm:flex-col gap-3 sm:border-l sm:border-border sm:pl-5 shrink-0">
            {[
              { v: streak, l: 'Day Streak' },
              { v: missed, l: 'Missed 30d' },
            ].map(({ v, l }) => (
              <div key={l} className="flex-1 sm:flex-none rounded border border-border bg-card p-3 text-center min-w-[80px]">
                <p className="text-2xl font-black text-primary leading-none font-mono">{v}</p>
                <p className="text-[10px] font-semibold font-mono uppercase tracking-wider text-muted-foreground/50 mt-1">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Prescription list ── */}
      <section className="flex flex-col gap-4">
        {/* Section header */}
        <div className="flex items-center justify-between gap-3">
          <SLabel pulse>Active Prescriptions</SLabel>
          <div className="flex items-center gap-1.5">
            {showSearch && (
              <input autoFocus type="text" placeholder="Find medication…" value={query}
                onChange={e => setQuery(e.target.value)}
                className="h-8 w-36 sm:w-48 px-3 rounded border border-primary/30 bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all placeholder:text-muted-foreground/35"/>
            )}
            {/* Search toggle */}
            <button onClick={() => { setShowSearch(v => !v); if (showSearch) setQuery(''); }}
              className={`w-8 h-8 rounded border flex items-center justify-center transition-all cursor-pointer ${
                showSearch ? 'bg-primary/10 border-primary/30 text-primary' : 'bg-transparent border-border text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/8'
              }`}>
              <Search size={13}/>
            </button>
            {/* Calendar toggle */}
            <button onClick={() => setShowCal(v => !v)}
              className={`w-8 h-8 rounded border flex items-center justify-center transition-all cursor-pointer ${
                showCal ? 'bg-primary/10 border-primary/30 text-primary' : 'bg-transparent border-border text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/8'
              }`}>
              <Calendar size={13}/>
            </button>
          </div>
        </div>

        {/* Adherence calendar */}
        {showCal && (
          <div className="rounded border border-border bg-card overflow-hidden au">
            {/* Calendar header */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/20">
              <p className="text-xs font-bold font-mono text-foreground uppercase tracking-wider flex items-center gap-2">
                <Calendar size={13} className="text-primary"/>
                {format(viewMonth, 'MMMM yyyy')}
              </p>
              <div className="flex items-center gap-1">
                <button onClick={() => setViewMonth(subMonths(viewMonth, 1))}
                  className="w-7 h-7 rounded border border-border flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/8 transition-all cursor-pointer">
                  <ChevronLeft size={13}/>
                </button>
                <button onClick={() => setViewMonth(new Date())} title="Today"
                  className="w-7 h-7 rounded border border-border flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/8 transition-all cursor-pointer">
                  <div className="w-1.5 h-1.5 rounded bg-primary"/>
                </button>
                <button onClick={() => setViewMonth(addMonths(viewMonth, 1))}
                  className="w-7 h-7 rounded border border-border flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/8 transition-all cursor-pointer">
                  <ChevronRight size={13}/>
                </button>
              </div>
            </div>

            <div className="p-4">
              {/* Day-of-week headers */}
              <div className="grid grid-cols-7 mb-1">
                {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => (
                  <div key={d} className="text-center text-[9px] font-black font-mono text-muted-foreground/40 uppercase tracking-wider py-1">{d}</div>
                ))}
              </div>

              {/* Calendar grid */}
              <div className="grid grid-cols-7 gap-px bg-border rounded overflow-hidden border border-border">
                {calDays.map((date, i) => {
                  const dateStr   = format(date, 'yyyy-MM-dd');
                  const inMonth   = isSameMonth(date, viewMonth);
                  const isToday   = isSameDay(date, new Date());
                  const takenDots = medications.filter(med =>
                    data?.adherence_history?.find(h =>
                      (h.medication_name === med.name || h.drug_code === med.drug_code) &&
                      h.status === 'Taken' && h.taken_timestamp?.startsWith(dateStr)
                    )
                  );
                  const hasActiveRange = medications.some(med => 
                    med.start_date && med.end_date && 
                    dateStr >= med.start_date && dateStr <= med.end_date
                  );

                  return (
                    <div key={i} className={`min-h-[56px] sm:min-h-[64px] p-1.5 sm:p-2 flex flex-col gap-1 relative overflow-hidden ${
                      !inMonth ? 'bg-muted/20 opacity-30' :
                      isToday  ? 'bg-primary/[0.04]' : 'bg-card'
                    }`}>
                      {hasActiveRange && (
                        <>
                          <div className="absolute inset-0 bg-primary/[0.03] pointer-events-none" />
                          <div className="absolute top-0 left-0 right-0 h-0.5 bg-primary/20 pointer-events-none" />
                        </>
                      )}
                      
                      <span className={`text-[10px] sm:text-[11px] font-mono leading-none z-10 ${isToday ? 'text-primary font-bold' : 'text-muted-foreground/50'}`}>
                        {date.getDate()}
                      </span>
                      <div className="flex flex-wrap gap-0.5 z-10">
                        {takenDots.map(med => (
                          <span key={med.id} title={`${med.name} taken`}
                            className="w-1.5 h-1.5 rounded bg-primary block"
                            style={{ boxShadow: '0 0 4px hsl(var(--primary)/0.5)' }}/>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-4 mt-3 text-[10px] font-mono text-muted-foreground/50">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded bg-primary block"/>
                  Dose taken
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded bg-border block"/>
                  No entry
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Prescriptions list */}
        {medications.length === 0 ? (
          <div className="py-16 flex flex-col items-center gap-3 rounded border border-dashed border-border bg-muted/10 text-muted-foreground">
            <Syringe size={26}/>
            <p className="font-mono text-xs">No active prescriptions.</p>
          </div>
        ) : (
          <div className="rounded border border-border bg-card overflow-hidden">
            {/* Desktop column headers — hidden on mobile */}
            <div className="hidden md:grid grid-cols-[1fr_auto_auto] gap-4 px-5 py-3 border-b border-border bg-muted/20">
              {['Medication', 'Instructions', 'Refill'].map((h, i) => (
                <p key={i} className={`text-[10px] font-black font-mono uppercase tracking-wider text-muted-foreground/50 m-0 ${i === 2 ? 'text-right' : ''}`}>{h}</p>
              ))}
            </div>

            <div className="divide-y divide-border">
              {medications.map(med => {
                const isReady = med.refillIn === 'Refill ready';
                return (
                  <div key={med.id} className="group hover:bg-muted/20 transition-colors">

                    {/* ── Mobile layout ── */}
                    <div className="md:hidden p-4 flex gap-3">
                      <IconBox className="border-primary/20 bg-primary/10 text-primary shrink-0">
                        <Syringe size={15}/>
                      </IconBox>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <p className="text-sm font-semibold text-foreground leading-tight">{med.name}</p>
                          <Pill className={med.status === 'active' ? 'text-primary bg-primary/10 border-primary/20' : 'text-muted-foreground bg-muted border-border'}>
                            {med.status}
                          </Pill>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2 flex-wrap">
                          <span>{med.dosage}</span>
                          <span className="text-border">·</span>
                          <span className="flex items-center gap-1"><Clock size={10} className="text-primary"/> {med.frequency}</span>
                        </div>
                        {med.instructions && (
                          <p className="text-[11px] text-muted-foreground/70 leading-snug mb-2">{med.instructions}</p>
                        )}
                        <div className="flex items-center justify-between gap-3 flex-wrap">
                          <Pill className={isReady ? 'text-primary bg-primary/10 border-primary/20' : 'text-muted-foreground bg-muted border-border'}>
                            {med.refillIn}
                          </Pill>
                          <button onClick={() => handleRefill(med.name)}
                            className="text-[11px] font-semibold font-mono text-primary hover:opacity-75 transition-opacity bg-transparent border-none cursor-pointer p-0">
                            Request Refill →
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* ── Desktop layout ── */}
                    <div className="hidden md:grid grid-cols-[1fr_auto_auto] gap-4 items-center px-5 py-4">
                      {/* Medication */}
                      <div className="flex items-center gap-3 min-w-0">
                        <IconBox className="border-primary/20 bg-primary/10 text-primary">
                          <Syringe size={15}/>
                        </IconBox>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <p className="text-sm font-semibold text-foreground truncate">{med.name}</p>
                            <Pill className={med.status === 'active' ? 'text-primary bg-primary/10 border-primary/20' : 'text-muted-foreground bg-muted border-border'}>
                              {med.status}
                            </Pill>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span>{med.dosage}</span>
                            <span className="text-border">·</span>
                            <span className="flex items-center gap-1"><Clock size={10} className="text-primary"/> {med.frequency}</span>
                          </div>
                        </div>
                      </div>

                      {/* Instructions */}
                      <div className="rounded border border-border bg-muted/20 px-3 py-2 max-w-[220px]">
                        <div className="flex items-center gap-1 mb-1">
                          <Info size={9} className="text-muted-foreground/40"/>
                          <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-muted-foreground/40">Instructions</span>
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-snug">{med.instructions || '—'}</p>
                      </div>

                      {/* Refill */}
                      <div className="flex flex-col items-end gap-1.5">
                        <Pill className={isReady ? 'text-primary bg-primary/10 border-primary/20' : 'text-muted-foreground bg-muted border-border'}>
                          {med.refillIn}
                        </Pill>
                        <button onClick={() => handleRefill(med.name)}
                          className="text-[10px] font-semibold font-mono text-primary hover:opacity-75 transition-opacity bg-transparent border-none cursor-pointer p-0">
                          Request Refill
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* ── Daily adherence matrix ── */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <SLabel>Daily Adherence Matrix</SLabel>
          {checkedCount > 0 && (
            <span className="text-[11px] font-mono font-semibold text-primary">
              {checkedCount} / {medications.length} logged
            </span>
          )}
        </div>

        <div className="rounded border border-border bg-card p-5 flex flex-col gap-5">
          {/* Header */}
          <div className="flex items-start gap-3">
            <IconBox className="border-primary/20 bg-primary/10 text-primary shrink-0">
              <CheckCircle2 size={16}/>
            </IconBox>
            <div>
              <p className="text-sm font-semibold text-foreground m-0">Mark today's doses</p>
              <p className="text-xs text-muted-foreground m-0 mt-0.5">
                Maintain your {compliance}% clinical consistency score.
              </p>
            </div>
          </div>

          {medications.length === 0 ? (
            <p className="text-xs text-muted-foreground/40 italic font-mono text-center py-6">No medications to log.</p>
          ) : (
            <>
              {/* Checklist grid — 1 col mobile, 2 col tablet, 3 col desktop */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {medications.map(med => {
                  const isDone = !!checked[med.id];
                  return (
                    <button key={med.id}
                      onClick={() => handleLogDose(med.id, med.drug_code)}
                      disabled={isDone || submitting}
                      className={[
                        'flex items-center justify-between px-4 py-3 rounded border text-left transition-all cursor-pointer',
                        isDone
                          ? 'border-primary/30 bg-primary/[0.05]'
                          : 'border-border bg-muted/20 hover:border-primary/30 hover:bg-primary/[0.04]',
                        (isDone || submitting) ? 'cursor-not-allowed' : '',
                      ].join(' ')}
                    >
                      <div className="flex items-center gap-3">
                        {/* Checkbox */}
                        <div className={`w-4 h-4 shrink-0 rounded border-2 flex items-center justify-center transition-all ${
                          isDone ? 'bg-primary border-primary' : 'border-muted-foreground/30'
                        }`}>
                          {isDone && <CheckCircle2 size={10} className="text-primary-foreground" strokeWidth={3}/>}
                        </div>
                        <div>
                          <p className={`text-xs font-semibold leading-none mb-0.5 ${isDone ? 'line-through text-muted-foreground/40' : 'text-foreground'}`}>
                            {med.name}
                          </p>
                          <p className="text-[10px] font-mono text-muted-foreground/50 uppercase">{med.frequency}</p>
                        </div>
                      </div>
                      <Pill className={isDone ? 'text-primary bg-primary/10 border-primary/20' : 'text-muted-foreground/40 bg-muted/30 border-border/50'}>
                        {isDone ? 'Logged' : 'Pending'}
                      </Pill>
                    </button>
                  );
                })}
              </div>

              {/* Log all button */}
              <div className="flex justify-center pt-1">
                <Btn
                  onClick={() => medications.forEach(m => handleLogDose(m.id, m.drug_code))}
                  disabled={submitting || checkedCount === medications.length}
                >
                  {submitting
                    ? <><Loader2 size={13} className="animate-spin"/> Logging…</>
                    : <><Plus size={13}/> Log All Morning Doses</>
                  }
                </Btn>
              </div>
            </>
          )}
        </div>
      </section>

      {/* ── Footer ── */}
      <div className="flex flex-wrap items-center justify-center gap-4 pt-4 border-t border-border">
        {[
          { Icon: Stethoscope, label: 'FDA Approved Protocols' },
          { Icon: AlertCircle, label: 'Emergency Override Enabled' },
          { Icon: Activity,    label: 'Real-time Agent 07 Sync' },
        ].map(({ Icon, label }, i, arr) => (
          <React.Fragment key={label}>
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
              <Icon size={11}/>{label}
            </div>
            {i < arr.length - 1 && <div className="h-3 w-px bg-border hidden sm:block"/>}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}