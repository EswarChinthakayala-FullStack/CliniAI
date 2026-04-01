import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Logo from '../../components/Logo';
import {
  Search, Clock, ChevronRight, User, Activity, Users, Loader2
} from 'lucide-react';

/* ═══════════════════════════════════════════════════════════
   PATIENT QUEUE
   Supabase theme: dark bg, green primary accent
   Rules: only `rounded`, Tailwind + shadcn CSS vars
   Mobile: card list | Desktop: table
   dark/light: pure CSS vars — zero hardcoded hex/zinc
═══════════════════════════════════════════════════════════ */

/* ── Urgency config (Tailwind classes only) ── */
const URGENCY = {
  emergency: {
    bar:   'bg-red-500',
    pill:  'text-red-500 bg-red-500/10 border-red-500/25',
    clock: 'text-red-500 animate-pulse',
    dot:   'bg-red-500',
    pulse: true,
    filter:'bg-red-500 text-white',
  },
  urgent: {
    bar:   'bg-amber-500',
    pill:  'text-amber-500 bg-amber-500/10 border-amber-500/25',
    clock: 'text-amber-500',
    dot:   'bg-amber-500',
    pulse: false,
    filter:'bg-amber-500 text-foreground',
  },
  routine: {
    bar:   'bg-primary',
    pill:  'text-primary bg-primary/10 border-primary/25',
    clock: 'text-muted-foreground',
    dot:   'bg-primary',
    pulse: false,
    filter:'bg-primary text-primary-foreground',
  },
};

const FILTERS = ['all', 'emergency', 'urgent', 'routine'];

/* ── Atoms ── */
const SLabel = ({ children }) => (
  <p className="text-[10px] font-black font-mono uppercase tracking-[0.12em] text-muted-foreground/50 m-0">{children}</p>
);

const Pill = ({ children, className = '' }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold font-mono uppercase tracking-wider ${className}`}>
    {children}
  </span>
);

/* ── Helper: clean binary-string DB artefacts ── */
const cleanStr = (str) => {
  if (!str) return str;
  let s = String(str);
  for (let i = 0; i < 3; i++) s = s.replace(/^[bB]['"](.*?)['"]$/, '$1').trim();
  return s;
};

const tierToUrgency = (tier) => {
  if (tier === 1) return 'emergency';
  if (tier === 2) return 'urgent';
  return 'routine';
};

/* ════════════════════════════════════════════════════════════
   MOBILE PATIENT CARD
════════════════════════════════════════════════════════════ */
const PatientCard = ({ patient, onClick }) => {
  const u = URGENCY[patient.urgency] ?? URGENCY.routine;
  return (
    <button
      onClick={onClick}
      className="w-full text-left rounded border border-border bg-card hover:border-primary/30 hover:bg-primary/[0.03] transition-all duration-150 overflow-hidden group cursor-pointer"
    >
      {/* Urgency accent bar */}
      <div className={`h-0.5 w-full ${u.bar}`}/>

      <div className="p-4 flex gap-3">
        {/* Avatar */}
        <div className="w-10 h-10 rounded border border-border bg-muted flex items-center justify-center text-muted-foreground group-hover:border-primary/30 group-hover:text-primary group-hover:bg-primary/8 transition-all shrink-0">
          <User size={16}/>
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-bold text-foreground m-0 leading-tight truncate">{patient.name}</p>
              <p className="text-[10px] font-mono text-muted-foreground/50 m-0 mt-0.5">
                {patient.age}Y · {patient.gender}
              </p>
            </div>
            <Pill className={u.pill}>{patient.urgency}</Pill>
          </div>

          <p className="text-xs text-muted-foreground m-0 mt-2 leading-relaxed line-clamp-2">{patient.complaint}</p>

          {/* Bottom row */}
          <div className="flex items-center justify-between mt-3 gap-2 flex-wrap">
            <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground/50">
              <span className="flex items-center gap-1">
                <Activity size={9} className="text-primary"/> HR: {patient.heartRate}
              </span>
              <span className="flex items-center gap-1">
                <Activity size={9} className="text-primary"/> BP: {patient.bp}
              </span>
            </div>
            <div className="flex items-center gap-1 text-[10px] font-mono font-bold text-foreground">
              <Clock size={10} className={u.clock}/>
              {patient.time} <span className="text-muted-foreground/50 font-normal ml-1">({patient.waitTime} wait)</span>
            </div>
          </div>
        </div>

        <ChevronRight size={14} className="text-muted-foreground/30 group-hover:text-primary mt-1 shrink-0 self-start transition-colors"/>
      </div>
    </button>
  );
};

/* ════════════════════════════════════════════════════════════
   MAIN
════════════════════════════════════════════════════════════ */
export default function PatientQueue() {
  const navigate = useNavigate();
  const [search,  setSearch]  = useState('');
  const [filter,  setFilter]  = useState('all');
  const [queue,   setQueue]   = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch('http://localhost:5000/api/clinical/queue')
      .then(r => r.json())
      .then(data => {
        if (data.queue) {
          const mapped = data.queue.map(p => ({
            ...p,
            id:         p.appointment_id,
            patient_id: p.patient_id,
            name:       p.patient_name
              ? p.patient_name.split(' ').map(cleanStr).join(' ')
              : 'Unknown',
            age:        p.patient_age > 0
              ? p.patient_age
              : (p.dob_str ? new Date().getFullYear() - parseInt(cleanStr(p.dob_str).split('-')[0]) : 0),
            gender:     cleanStr(p.patient_gender) || '—',
            urgency:    tierToUrgency(p.triage_tier),
            waitTime:   `${p.wait_time}m`,
            complaint:  p.complaint || 'Triage session finalized',
            heartRate:  p.heartRate || '—',
            bp:         p.bp        || '—/—',
          }));
          setQueue(mapped);
        }
        setLoading(false);
      })
      .catch(err => { console.error('Queue fetch error:', err); setLoading(false); });
  }, []);

  const filtered = queue.filter(p => {
    const q = search.toLowerCase();
    return (
      (filter === 'all' || p.urgency === filter) &&
      (p.name.toLowerCase().includes(q) || p.complaint.toLowerCase().includes(q))
    );
  });

  /* Urgency counts */
  const counts = { emergency: 0, urgent: 0, routine: 0 };
  queue.forEach(p => { if (counts[p.urgency] !== undefined) counts[p.urgency]++; });

  const goToPatient = (patient) =>
    navigate(`/clinical/patient/${patient.id}`, { state: { queueItem: patient } });

  return (
    <div className="w-full max-w-6xl mx-auto pb-16 flex flex-col gap-6 au">
      <style>{`
        @keyframes fade-in { from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);} }
        .au { animation: fade-in 0.4s ease both; }
        @keyframes ping-dot { 0%,100%{transform:scale(1);opacity:.65;} 50%{transform:scale(2.2);opacity:0;} }
      `}</style>

       <div className="gw-grid-bg" />
      <div className="gw-glow" />


      {/* ── Page header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded border border-primary/20 bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Users size={18}/>
          </div>
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground m-0">Clinical Triage Queue</h1>
            <p className="text-xs text-muted-foreground m-0 mt-0.5 font-mono">
              Managed by Agent 02 — Triage Intelligence
            </p>
          </div>
        </div>

        {/* Urgency summary chips */}
        <div className="flex items-center gap-2 flex-wrap">
          {Object.entries(counts).map(([u, n]) => {
            const cfg = URGENCY[u];
            return (
              <div key={u} className={`flex items-center gap-1.5 px-2.5 py-1 rounded border font-mono text-[10px] font-bold uppercase ${cfg.pill}`}>
                <span className={`w-1.5 h-1.5 rounded shrink-0 ${cfg.dot} ${cfg.pulse ? 'animate-pulse' : ''}`}/>
                {n} {u}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Search + filter ── */}
      <div className="flex flex-col sm:flex-row gap-3">
        {/* Search */}
        <div className="relative flex-1 sm:max-w-xs">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/50 pointer-events-none"/>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search patient or complaint…"
            className="w-full h-9 pl-9 pr-4 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/35 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all"
          />
        </div>

        {/* Filter tabs */}
        <div className="flex items-center gap-1 p-1 rounded border border-border bg-muted/30">
          {FILTERS.map(f => {
            const active = filter === f;
            const cfg    = URGENCY[f];
            return (
              <button key={f} onClick={() => setFilter(f)}
                className={[
                  'h-7 px-3 rounded text-[10px] font-bold font-mono uppercase tracking-wide transition-all duration-150 cursor-pointer border-none',
                  active
                    ? (cfg ? cfg.filter : 'bg-foreground text-background')
                    : 'text-muted-foreground hover:text-foreground hover:bg-accent bg-transparent',
                ].join(' ')}>
                {f}
              </button>
            );
          })}
        </div>
      </div>

      {/* ════════ LOADING STATE ════════ */}
      {loading && (
        <div className="py-24 flex flex-col items-center gap-4 text-muted-foreground">
          <Logo className="animate-spin" variant="icon"/>
          <span className="font-mono text-[10px] uppercase tracking-widest">Synchronising Patient Nodes…</span>
        </div>
      )}

      {/* ════════ EMPTY STATE ════════ */}
      {!loading && filtered.length === 0 && (
        <div className="py-20 flex flex-col items-center gap-3 rounded border border-dashed border-border bg-muted/10 text-muted-foreground/40">
          <Users size={26}/>
          <p className="font-mono text-xs uppercase tracking-widest">No patients match this filter.</p>
        </div>
      )}

      {/* ════════ MOBILE — card list (hidden on md+) ════════ */}
      {!loading && filtered.length > 0 && (
        <div className="flex flex-col gap-2 md:hidden">
          {filtered.map(patient => (
            <PatientCard key={patient.id} patient={patient} onClick={() => goToPatient(patient)}/>
          ))}
        </div>
      )}

      {/* ════════ DESKTOP — table (hidden on mobile) ════════ */}
      {!loading && filtered.length > 0 && (
        <div className="hidden md:block rounded border border-border bg-card overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/10">
                {['Priority', 'Patient', 'Complaint & Vitals', 'Wait', ''].map((h, i) => (
                  <th key={i} className={`px-5 py-3 text-[10px] font-black font-mono uppercase tracking-wider text-muted-foreground/45 ${i === 4 ? 'text-right' : ''}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map(patient => {
                const u = URGENCY[patient.urgency] ?? URGENCY.routine;
                return (
                  <tr key={patient.id}
                    onClick={() => goToPatient(patient)}
                    className="group transition-colors hover:bg-muted/20 cursor-pointer">

                    {/* Priority */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-0.5 h-8 rounded shrink-0 ${u.bar}`}/>
                        <Pill className={u.pill}>{patient.urgency}</Pill>
                      </div>
                    </td>

                    {/* Patient */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded border border-border bg-muted flex items-center justify-center text-muted-foreground group-hover:border-primary/30 group-hover:text-primary group-hover:bg-primary/8 transition-all shrink-0">
                          <User size={14}/>
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground m-0 leading-snug">{patient.name}</p>
                          <p className="text-[10px] font-mono text-muted-foreground/50 m-0">
                            {patient.age}Y · {patient.gender} · {String(patient.id).slice(0, 8)}…
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Complaint + vitals */}
                    <td className="px-5 py-4 max-w-[240px]">
                      <p className="text-xs text-muted-foreground leading-relaxed truncate m-0">{patient.complaint}</p>
                      <div className="flex items-center gap-3 font-mono text-[10px] text-muted-foreground/50 mt-1.5">
                        <span className="flex items-center gap-1">
                          <Activity size={9} className="text-primary"/> HR: {patient.heartRate}
                        </span>
                        <span className="flex items-center gap-1">
                          <Activity size={9} className="text-primary"/> BP: {patient.bp}
                        </span>
                      </div>
                    </td>

                    {/* Wait */}
                    <td className="px-5 py-4">
                      <p className="text-xs font-bold font-mono text-foreground m-0 flex items-center gap-1.5">
                        <Clock size={11} className={u.clock}/> {patient.time}
                      </p>
                      <p className="text-[10px] font-mono text-muted-foreground/50 m-0 mt-0.5 flex items-center gap-1">
                        <Clock size={9}/> {patient.waitTime} wait
                      </p>
                    </td>

                    {/* Action */}
                    <td className="px-5 py-4 text-right">
                      <div className="w-7 h-7 rounded border border-border flex items-center justify-center text-muted-foreground/30 group-hover:text-primary group-hover:border-primary/30 group-hover:bg-primary/8 transition-all opacity-0 group-hover:opacity-100 ml-auto">
                        <ChevronRight size={13}/>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Footer ── */}
      {!loading && (
        <div className="flex items-center justify-between gap-4 pt-4 border-t border-border flex-wrap">
          <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
            <span className="relative flex w-1.5 h-1.5">
              <span className="absolute inset-0 rounded bg-primary opacity-70"
                style={{ animation: 'ping-dot 1.6s ease-in-out infinite' }}/>
              <span className="relative block w-1.5 h-1.5 rounded bg-primary"/>
            </span>
            Real-time Triage Feed Active
          </div>
          <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
            {filtered.length} of {queue.length} patients · Sorted by Urgency
          </div>
        </div>
      )}
    </div>
  );
}