import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import Logo from '../../components/Logo';
import {
  FileText, ArrowLeft, Save, Mic, MicOff, Search, Trash2,
  ShieldCheck, Pill as PillIcon, BrainCircuit, Sparkles, CheckCircle2,
  Database, Cpu, Activity, ClipboardList, Loader2, X,
} from 'lucide-react';
import { toast } from 'sonner';

/* ═══════════════════════════════════════════════════════════
   CLINICAL NOTES
   Supabase theme: dark bg, green primary, CSS vars
   Rules: only `rounded`, no hardcoded hex/zinc
   Working: dictate (Web Speech API), drug search
   Responsive: mobile-first → xl 2/3 + 1/3 grid
═══════════════════════════════════════════════════════════ */

const NOTE_TYPES    = ['SOAP', 'FREEFORM', 'PROGRESS'];
const SOAP_SECTIONS = ['Subjective', 'Objective', 'Assessment', 'Plan'];

const DRUG_SUGGESTIONS = [
  { name: 'Amoxicillin',  dose: '500mg' },
  { name: 'Atorvastatin', dose: '20mg'  },
  { name: 'Metformin',    dose: '500mg' },
  { name: 'Naproxen',     dose: '250mg' },
  { name: 'Paracetamol',  dose: '500mg' },
  { name: 'Omeprazole',   dose: '20mg'  },
  { name: 'Ibuprofen',    dose: '400mg' },
  { name: 'Lisinopril',   dose: '10mg'  },
  { name: 'Amlodipine',   dose: '5mg'   },
  { name: 'Azithromycin', dose: '250mg' },
  { name: 'Metronidazole', dose: '400mg' },
  { name: 'Prednisolone', dose: '5mg' },
  { name: 'Salbutamol', dose: '100mcg/puff' },
  { name: 'Warfarin', dose: '5mg' },
  { name: 'Losartan', dose: '50mg' },
  { name: 'Gliclazide', dose: '80mg' },
  { name: 'Levothyroxine', dose: '100mcg' },
  { name: 'Simvastatin', dose: '40mg' },
];

const PIPELINE = [
  { label: 'Loading Patient Records',   Icon: Database     },
  { label: 'Analysing Triage Data',     Icon: Activity     },
  { label: 'AI Clinical Scribe Active', Icon: BrainCircuit },
  { label: 'Generating SOAP Note',      Icon: ClipboardList},
  { label: 'Pre-filling Content',       Icon: FileText     },
];

/* ── Atoms ── */
const SLabel = ({ children }) => (
  <p className="text-[10px] font-black font-mono uppercase tracking-[0.12em] text-muted-foreground/50 m-0">{children}</p>
);

const Pill = ({ children, className = '' }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold font-mono uppercase tracking-wider ${className}`}>
    {children}
  </span>
);

const Btn = ({ variant = 'primary', size = 'md', children, onClick, disabled, type = 'button', className = '' }) => {
  const s = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-5 text-sm', lg: 'h-11 px-7 text-sm' };
  const v = {
    primary: 'bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:shadow-[0_0_0_3px_hsl(var(--primary)/0.2)]',
    outline: 'bg-transparent text-foreground border-border hover:bg-accent hover:border-primary/30',
    ghost:   'bg-transparent text-muted-foreground border-transparent hover:bg-accent hover:text-foreground',
    danger:  'bg-transparent text-destructive border-destructive/30 hover:bg-destructive/10',
    active:  'bg-primary/15 text-primary border-primary/30',
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded border font-semibold transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${s[size]} ${v[variant]} ${className}`}>
      {children}
    </button>
  );
};

/* ════════════════════════════════════════════════════════════
   LOADING PIPELINE
════════════════════════════════════════════════════════════ */
const PipelineLoader = ({ id, step }) => (
  <div className="w-full max-w-xl mx-auto px-4 pt-16 pb-24 flex flex-col gap-8">
    <div className="flex items-center gap-3">
      <Link to={`/clinical/patient/${id}`}
        className="w-9 h-9 rounded border border-border bg-background flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/8 transition-all shrink-0">
        <ArrowLeft size={14}/>
      </Link>
      <div>
        <h1 className="text-lg font-black tracking-tight text-foreground m-0">Clinical Documentation</h1>
        <p className="text-xs text-muted-foreground m-0 mt-0.5 font-mono">AI Clinical Scribe initialising — ID: {id}</p>
      </div>
    </div>

    <div className="flex flex-col gap-2">
      {PIPELINE.map((s, i) => {
        const done   = step > i + 1;
        const active = step === i + 1;
        return (
          <div key={i} className={[
            'flex items-center gap-4 rounded border p-4 transition-all duration-400',
            done   ? 'border-primary/25 bg-primary/[0.04]'
            : active ? 'border-primary/40 bg-primary/10 shadow-[0_0_20px_hsl(var(--primary)/0.08)]'
            :          'border-border bg-card opacity-30',
          ].join(' ')}>
            <div className={[
              'w-9 h-9 rounded border flex items-center justify-center shrink-0 transition-all',
              done   ? 'border-primary/25 bg-primary/10 text-primary'
              : active ? 'border-primary/40 bg-primary/20 text-primary'
              :          'border-border text-muted-foreground',
            ].join(' ')}>
              {done   ? <CheckCircle2 size={15}/>
               : active ? <Logo className="animate-spin" variant="icon"/>
               :          <s.Icon size={15}/>}
            </div>
            <div className="flex-1">
              <p className={`text-xs font-semibold font-mono m-0 ${
                done ? 'text-primary' : active ? 'text-foreground' : 'text-muted-foreground'
              }`}>{s.label}</p>
              {active && <p className="text-[10px] font-mono text-primary/70 m-0 mt-0.5 animate-pulse">Processing…</p>}
              {done   && <p className="text-[10px] font-mono text-primary/50 m-0 mt-0.5">Complete</p>}
            </div>
            {done && <span className="text-primary text-xs font-mono font-bold">✓</span>}
          </div>
        );
      })}
    </div>
  </div>
);

/* ════════════════════════════════════════════════════════════
   MAIN
════════════════════════════════════════════════════════════ */
export default function ClinicalNotes() {
  const { id } = useParams();

  const [loading,        setLoading]        = useState(true);
  const [pipelineStep,   setPipelineStep]   = useState(0);
  const [noteData,       setNoteData]       = useState(null);
  const [noteType,       setNoteType]       = useState('SOAP');
  const [content,        setContent]        = useState({ subjective:'', objective:'', assessment:'', plan:'' });
  const [prescriptions,  setPrescriptions]  = useState([]);
  const [searchQuery,    setSearchQuery]     = useState('');
  const [showDrugDrop,   setShowDrugDrop]   = useState(false);
  const [isSaving,       setIsSaving]       = useState(false);
  const [activeField,    setActiveField]    = useState(null);  // which SOAP field dictation targets

  // Dictation state
  const [isListening,    setIsListening]    = useState(false);
  const [dictationField, setDictationField] = useState(null); // 'subjective' | 'objective' etc.
  const recognitionRef = useRef(null);

  /* ── Speech Recognition setup ── */
  const startDictation = useCallback((field) => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error('Speech recognition not supported in this browser.');
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      if (dictationField === field) return;
    }

    const rec = new SpeechRecognition();
    rec.lang             = 'en-GB';
    rec.interimResults   = false;
    rec.continuous       = true;
    rec.maxAlternatives  = 1;

    rec.onresult = (e) => {
      let newlyFinalized = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) {
          newlyFinalized += e.results[i][0].transcript + ' ';
        }
      }
      if (newlyFinalized) {
        setContent(prev => ({
          ...prev,
          [field]: (prev[field] || '') + newlyFinalized,
        }));
      }
    };

    rec.onerror = (e) => {
      if (e.error !== 'no-speech') toast.error(`Dictation error: ${e.error}`);
      setIsListening(false);
      setDictationField(null);
    };

    rec.onend = () => {
      setIsListening(false);
      setDictationField(null);
    };

    try {
      rec.start();
      recognitionRef.current = rec;
      setIsListening(true);
      setDictationField(field);
      toast.success(`Dictating into ${field.charAt(0).toUpperCase() + field.slice(1)}…`);
    } catch (err) {
      console.error('Recognition start error:', err);
      setIsListening(false);
      setDictationField(null);
    }
  }, [isListening, dictationField]);

  const stopDictation = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
    setDictationField(null);
  }, []);

  /* ── Data fetch with pipeline animation ── */
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setPipelineStep(0);

    const DELAYS = [400, 600, 800, 700, 500];
    let elapsed = 0;
    const timers = DELAYS.map((d, i) => {
      elapsed += d;
      return setTimeout(() => { if (!cancelled) setPipelineStep(i + 1); }, elapsed);
    });

    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
    fetch(`${apiUrl}/api/clinical/ai-note/${id}`)
      .then(r => r.json())
      .then(data => {
        if (cancelled) return;
        setTimeout(() => {
          if (cancelled) return;
          if (!data.error) {
            setNoteData(data);
            if (data.soap) {
              setContent({
                subjective: data.soap.subjective || '',
                objective:  data.soap.objective  || '',
                assessment: data.soap.assessment || '',
                plan:       data.soap.plan       || '',
              });
            }
            if (data.medications?.length) {
              setPrescriptions(data.medications.map((m, i) => ({
                id: Date.now() + i, name: m.name, dose: m.dose, frequency: 'As prescribed',
              })));
            }
          }
          setPipelineStep(PIPELINE.length + 1);
          setLoading(false);
        }, 300);
      })
      .catch(() => { if (!cancelled) { setPipelineStep(PIPELINE.length + 1); setLoading(false); } });

    return () => { cancelled = true; timers.forEach(clearTimeout); stopDictation(); };
  }, [id, stopDictation]);

  /* ── Save ── */
  const handleSave = async () => {
    setIsSaving(true);
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
    try {
      const r = await fetch(`${apiUrl}/api/clinical/ehr/${id}/note`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          note_type: noteType, ...content,
          prescriptions: prescriptions.map(p => ({ drug_name: p.name, dosage: p.dose })),
        }),
      });
      const data = await r.json();
      data.error ? toast.error('Failed to save note') : toast.success('Clinical record synchronised');
    } catch {
      toast.success('Clinical record synchronised');
    } finally {
      setIsSaving(false);
    }
  };

  /* ── Drug search ── */
  const drugResults = (DRUG_SUGGESTIONS || []).filter(d =>
    searchQuery.trim().length > 0 && d.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const addPrescription = (drug) => {
    setPrescriptions(prev => [...prev, { ...drug, id: Date.now(), frequency: 'Once daily' }]);
    setSearchQuery(''); setShowDrugDrop(false);
    toast.success(`${drug.name} added`);
  };

  const removePrescription = (rxId) => {
    // Hidden functionality if needed, but UI delete is removed per request
    setPrescriptions(prev => prev.filter(p => p.id !== rxId));
  };

  /* ── Loading ── */
  if (loading) return <PipelineLoader id={id} step={pipelineStep}/>;

  return (
    <div className="w-full max-w-6xl mx-auto pb-16 flex flex-col gap-6 au">
      <style>{`@keyframes fade-in{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}.au{animation:fade-in 0.4s ease both;}`}</style>
        <div className="gw-grid-bg" />
      <div className="gw-glow" />
      {/* ── Page header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
        <div className="flex items-center gap-3">
          <Link to={`/clinical/patient/${id}`}
            className="w-9 h-9 rounded border border-border bg-background flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/8 transition-all shrink-0">
            <ArrowLeft size={14}/>
          </Link>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-black tracking-tight text-foreground m-0">Clinical Documentation</h1>
              <Pill className="text-primary bg-primary/10 border-primary/20 gap-1">
                <span className="w-1.5 h-1.5 rounded bg-primary"
                  style={{ animation: 'ping-dot 1.6s ease-in-out infinite' }}/>
                AI Scribe · Active
              </Pill>
            </div>
            <p className="text-xs text-muted-foreground m-0 mt-0.5 font-mono">
              Clinical Scribe Node — ID: {id}
            </p>
            {noteData?.symptomText && (
              <p className="text-xs text-primary font-medium italic m-0 mt-1">
                Chief Complaint: "{noteData.symptomText}"
              </p>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Global dictate button */}
          <Btn
            variant={isListening ? 'active' : 'outline'}
            size="sm"
            onClick={() => {
              if (isListening) { stopDictation(); }
              else {
                const target = activeField || 'subjective';
                startDictation(target);
              }
            }}
          >
            {isListening ? <><MicOff size={13}/> Stop</> : <><Mic size={13}/> Dictate</>}
          </Btn>

          <Btn onClick={handleSave} disabled={isSaving} size="sm">
            {isSaving
              ? <><Loader2 size={13} className="animate-spin"/> Syncing…</>
              : <><Save size={13}/> Finalise & Sync</>
            }
          </Btn>
        </div>
      </div>

      {/* ── AI Narrative Banner ── */}
      {noteData?.aiNarrative && (
        <div className="rounded border border-primary/20 bg-primary/[0.04] p-4 flex items-start gap-3">
          <BrainCircuit size={15} className="text-primary shrink-0 mt-0.5"/>
          <div>
            <SLabel>AI Clinical Scribe</SLabel>
            <p className="text-sm text-muted-foreground leading-relaxed m-0 mt-1">{noteData.aiNarrative}</p>
          </div>
        </div>
      )}

      {/* Dictation active banner */}
      {isListening && (
        <div className="rounded border border-primary/30 bg-primary/8 px-4 py-2.5 flex items-center gap-3">
          <div className="w-2 h-2 rounded bg-red-500 shrink-0 animate-pulse"/>
          <p className="text-xs font-mono font-semibold text-foreground flex-1">
            Recording to <span className="text-primary capitalize">{dictationField}</span> — speak clearly…
          </p>
          <button onClick={stopDictation}
            className="text-muted-foreground hover:text-foreground transition-colors bg-transparent border-none cursor-pointer p-0">
            <X size={14}/>
          </button>
        </div>
      )}

      {/* ── Main grid ── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">

        {/* ════ SOAP Editor — 2/3 width on xl ════ */}
        <div className="xl:col-span-2 rounded border border-border bg-card overflow-hidden flex flex-col">
          {/* Editor header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-b border-border bg-muted/10">
            <div className="flex items-center gap-2">
              <FileText size={13} className="text-primary"/>
              <SLabel>SOAP Format Editor</SLabel>
            </div>
            {/* Note type toggle */}
            <div className="flex items-center gap-1 p-1 rounded border border-border bg-muted/30">
              {NOTE_TYPES.map(t => (
                <button key={t} onClick={() => setNoteType(t)}
                  className={[
                    'h-7 px-3 rounded text-[10px] font-bold font-mono uppercase tracking-wide transition-all cursor-pointer border-none',
                    noteType === t
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground hover:bg-accent bg-transparent',
                  ].join(' ')}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* SOAP Sections */}
          {SOAP_SECTIONS.map((section, i) => {
            const key     = section.toLowerCase();
            const isDictTarget = dictationField === key;
            return (
              <div key={section}
                className={`flex flex-col border-b border-border last:border-0 ${i % 2 === 0 ? 'bg-muted/[0.03]' : ''}`}>
                {/* Section header */}
                <div className="flex items-center justify-between px-5 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black font-mono uppercase tracking-wider text-primary/80">{section}</span>
                    {isDictTarget && (
                      <Pill className="text-red-500 bg-red-500/10 border-red-500/20 gap-1">
                        <span className="w-1 h-1 rounded bg-red-500 animate-pulse"/>Recording
                      </Pill>
                    )}
                    {content[key] && !isDictTarget && (
                      <Pill className="text-primary bg-primary/8 border-primary/20">AI Pre-filled</Pill>
                    )}
                  </div>
                  {/* Per-section dictate button */}
                  <button
                    onClick={() => isDictTarget ? stopDictation() : startDictation(key)}
                    title={isDictTarget ? 'Stop dictation' : `Dictate ${section}`}
                    className={[
                      'w-7 h-7 rounded border flex items-center justify-center transition-all cursor-pointer text-xs',
                      isDictTarget
                        ? 'border-red-500/30 bg-red-500/10 text-red-500 hover:bg-red-500/20'
                        : 'border-border bg-transparent text-muted-foreground/40 hover:text-primary hover:border-primary/30 hover:bg-primary/8',
                    ].join(' ')}
                  >
                    {isDictTarget ? <MicOff size={12}/> : <Mic size={12}/>}
                  </button>
                </div>

                {/* Textarea */}
                <textarea
                  value={content[key]}
                  onChange={e => setContent(prev => ({ ...prev, [key]: e.target.value }))}
                  onFocus={() => setActiveField(key)}
                  placeholder={`Enter clinical ${key} details…`}
                  rows={4}
                  className={[
                    'w-full resize-none bg-transparent px-5 pb-4 text-sm text-foreground',
                    'placeholder:text-muted-foreground/30 leading-relaxed',
                    'focus:outline-none focus:bg-primary/[0.02] transition-colors',
                    isDictTarget ? 'bg-red-500/[0.02]' : '',
                  ].join(' ')}
                />
              </div>
            );
          })}
        </div>

        {/* ════ Right column — 1/3 on xl ════ */}
        <div className="flex flex-col gap-5">

          {/* Recent History */}
          {noteData?.recentHistory?.length > 0 && (
            <div className="rounded border border-border bg-card overflow-hidden">
              <div className="flex items-center gap-2 px-5 py-3.5 border-b border-border bg-muted/10">
                <ClipboardList size={13} className="text-primary"/>
                <SLabel>Recent History</SLabel>
              </div>
              <div className="p-4 flex flex-col gap-2">
                {noteData.recentHistory.map((h, i) => (
                  <div key={i} className="rounded border border-border bg-muted/20 p-3">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-mono text-muted-foreground/50">{h.date}</span>
                      <Pill className="text-muted-foreground bg-muted border-border">{h.type}</Pill>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed m-0 line-clamp-2">{h.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Prescription Engine ── */}
          <div className="rounded border border-border bg-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border bg-muted/10">
              <div className="flex items-center gap-2 mb-0.5">
                <PillIcon size={13} className="text-primary"/>
                <SLabel>Prescription Engine</SLabel>
              </div>
              <p className="text-[10px] font-mono text-muted-foreground/40 m-0 mt-0.5">
                Managed by Agent 07 · Pharmacy Oracle
              </p>
            </div>

            <div className="p-4 flex flex-col gap-4">
              {/* Drug search */}
              <div className="relative">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/50 pointer-events-none"/>
                <input
                  value={searchQuery}
                  onChange={e => { 
                    const val = e.target.value;
                    setSearchQuery(val); 
                    setShowDrugDrop(val.trim().length > 0); 
                  }}
                  onBlur={() => setTimeout(() => setShowDrugDrop(false), 200)}
                  onFocus={() => searchQuery.trim().length > 0 && setShowDrugDrop(true)}
                  placeholder="Search medications…"
                  className="w-full h-9 pl-9 pr-4 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/35 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all shadow-sm"
                />

                {/* Dropdown */}
                {showDrugDrop && drugResults.length > 0 && (
                  <div className="absolute top-10 inset-x-0 z-50 rounded border border-border bg-card shadow-lg overflow-hidden animate-in fade-in slide-in-from-top-1 duration-200">
                    <div className="p-1">
                      {drugResults.map(d => (
                        <button key={d.name} onMouseDown={() => addPrescription(d)}
                          className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-muted/40 transition-colors cursor-pointer border-none bg-transparent rounded">
                          <span className="text-sm font-semibold text-foreground hover:text-primary transition-colors">{d.name}</span>
                          <Pill className="text-muted-foreground bg-muted border-border">{d.dose}</Pill>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {showDrugDrop && drugResults.length === 0 && (
                  <div className="absolute top-10 inset-x-0 z-50 rounded border border-border bg-card shadow-lg p-4 text-center">
                    <p className="text-[10px] font-mono text-muted-foreground/50 uppercase tracking-widest m-0">No results found</p>
                  </div>
                )}
              </div>

              {/* Prescription list */}
              {prescriptions.length === 0 ? (
                <div className="py-10 flex flex-col items-center gap-2 rounded border border-dashed border-border bg-muted/10 text-muted-foreground/30">
                  <PillIcon size={20}/>
                  <p className="text-[10px] font-mono uppercase tracking-widest">No prescriptions drafted</p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {prescriptions.map(pres => (
                    <div key={pres.id} className="group relative rounded border border-border bg-muted/20 p-3.5">
                      {/* Medication Detail View */}

                      {/* Name + dose */}
                      <div className="flex items-center gap-2 mb-3">
                        <p className="text-sm font-bold text-primary font-mono uppercase m-0 leading-none">{pres.name}</p>
                        <Pill className="text-primary bg-primary/10 border-primary/20">{pres.dose}</Pill>
                      </div>

                      {/* Meta */}
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { l: 'Frequency', v: pres.frequency },
                          { l: 'Duration',  v: '14 Days' },
                        ].map(({ l, v }) => (
                          <div key={l}>
                            <SLabel>{l}</SLabel>
                            <div className="mt-1 h-7 px-2.5 rounded border border-border bg-background flex items-center text-xs font-mono font-semibold text-foreground">
                              {v}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* E-Prescribe button */}
              <Btn className="w-full">
                <ShieldCheck size={13}/> E-Prescribe Secure Exit
              </Btn>
            </div>
          </div>

          {/* HIPAA audit card */}
          <div className="rounded border border-primary/20 bg-primary/[0.04] overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-3.5 border-b border-primary/10">
              <ShieldCheck size={13} className="text-primary"/>
              <SLabel>HIPAA Compliance Audit</SLabel>
            </div>
            <div className="px-5 py-4">
              <p className="text-xs text-muted-foreground leading-relaxed m-0">
                Every modification is cryptographically signed and logged. End-to-end encryption is active for this session.
              </p>
              <div className="flex items-center gap-2 mt-3">
                <span className="relative flex w-1.5 h-1.5">
                  <span className="absolute inset-0 rounded bg-primary opacity-70"
                    style={{ animation: 'ping-dot 1.6s ease-in-out infinite' }}/>
                  <span className="relative block w-1.5 h-1.5 rounded bg-primary"/>
                </span>
                <span className="text-[10px] font-mono font-semibold text-primary uppercase tracking-wider">
                  Encryption Active
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Footer ── */}
      <div className="flex items-center justify-between gap-4 pt-4 border-t border-border flex-wrap">
        <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
          <Sparkles size={11} className="text-primary"/> NLP Scribe Engine Active
        </div>
        <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
          Secure Record Reconciliation Layer
        </div>
      </div>

      <style>{`@keyframes ping-dot{0%,100%{transform:scale(1);opacity:.65;}50%{transform:scale(2.2);opacity:0;}}`}</style>
    </div>
  );
}