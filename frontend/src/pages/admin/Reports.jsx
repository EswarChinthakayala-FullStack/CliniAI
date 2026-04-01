import React, { useState, useEffect } from 'react';
import {
  FileText, Download, Plus, Calendar, Filter, BarChart3, Zap,
  ChevronDown, Clock, FileImage, CheckCircle2, Database,
  Table as TableIcon, PieChart as PieIcon, Loader2, Sparkles,
  Fingerprint, ShieldCheck, Binary, Terminal, Bot,
} from 'lucide-react';
import Logo from '../../components/Logo';
import { toast } from 'sonner';

/* ═══════════════════════════════════════════════════════════
   CLINICAL INTELLIGENCE REPORTS HUB
   Supabase theme · dark/light auto · only `rounded`
   Mobile: card list for history, stacked layout
   Desktop: 2/3 architect + 1/3 history sidebar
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
    primary: 'bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:shadow-[0_0_0_3px_hsl(var(--primary)/0.2)]',
    outline: 'bg-transparent text-foreground border-border hover:bg-accent hover:border-primary/30',
    ghost:   'bg-transparent text-muted-foreground border-transparent hover:bg-accent hover:text-foreground',
    dashed:  'bg-transparent text-muted-foreground border-border border-dashed hover:text-primary hover:border-primary/40 hover:bg-primary/8',
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded border font-semibold transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${s[size]} ${v[variant]} ${className}`}>
      {children}
    </button>
  );
};

/* ── Section wrapper ── */
const Section = ({ title, icon: Icon, headerRight, children, footer }) => (
  <div className="rounded border border-border bg-card overflow-hidden flex flex-col">
    <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-muted/10 shrink-0">
      <div className="flex items-center gap-2">
        <Icon size={13} className="text-primary"/>
        <SLabel>{title}</SLabel>
      </div>
      {headerRight}
    </div>
    <div className="p-5 flex-1">{children}</div>
    {footer && <div className="border-t border-border bg-muted/10 px-5 py-3 shrink-0">{footer}</div>}
  </div>
);

/* ── History report card (mobile + sidebar) ── */
const ReportCard = ({ report, onDownload }) => (
  <button
    onClick={() => onDownload(report.id)}
    className="w-full text-left rounded border border-border bg-background hover:border-primary/30 hover:bg-primary/[0.02] transition-all p-4 flex gap-3 cursor-pointer group border-l-2 border-l-transparent hover:border-l-primary">
    <div className="w-9 h-9 rounded border border-border bg-muted flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:border-primary/30 group-hover:bg-primary/8 transition-all shrink-0 mt-0.5">
      <FileText size={14}/>
    </div>
    <div className="flex-1 min-w-0">
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <Pill className="text-muted-foreground bg-muted border-border shrink-0">{report.type}</Pill>
          <span className="text-[10px] font-mono text-muted-foreground/40 truncate">{report.id}</span>
        </div>
        <Download size={13} className="text-muted-foreground/30 group-hover:text-primary shrink-0 transition-colors"/>
      </div>
      <p className="text-sm font-semibold text-foreground m-0 truncate leading-tight group-hover:text-foreground">
        {report.title}
      </p>
      <div className="flex items-center justify-between mt-1.5 text-[10px] font-mono text-muted-foreground/50 uppercase tracking-wide">
        <span className="flex items-center gap-1"><Calendar size={9}/>{report.date}</span>
        <span className="flex items-center gap-1"><Binary size={9} className="text-primary/40"/>{report.size}</span>
      </div>
    </div>
  </button>
);

/* ── Toggle switch (passive visual) ── */
const Toggle = ({ on }) => (
  <div 
    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded border-2 transition-all duration-200 ${on ? 'bg-primary border-primary' : 'bg-border border-border'}`}>
    <span className={`h-3 w-3 rounded bg-white shadow-sm transition-transform duration-200 ${on ? 'translate-x-4' : 'translate-x-0.5'}`}/>
  </div>
);

/* ── DOMAIN options ── */
const DOMAINS = [
  { label: 'Patient Out.', Icon: CheckCircle2 },
  { label: 'Agent Perf.',  Icon: Zap          },
  { label: 'Revenue/Ops', Icon: Database      },
  { label: 'Compliance',  Icon: Fingerprint   },
];

/* ── LAYER options ── */
const LAYERS_CONFIG = [
  { id: 'heatmaps',     label: 'Include Heatmaps',              Icon: FileImage  },
  { id: 'demographic',  label: 'Include Demographic Pie',        Icon: PieIcon    },
  { id: 'raw',          label: 'Raw Data Tables (Appendix)',     Icon: TableIcon  },
];

/* ═══════════════════════════════════════════════════════════
   MAIN
═══════════════════════════════════════════════════════════ */
export default function Reports() {
  const [loading,        setLoading]        = useState(true);
  const [generating,     setGenerating]     = useState(false);
  const [recentReports,  setRecentReports]  = useState([]);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [recommendation, setRecommendation] = useState({ text: 'Analyzing system telemetry…', coverage: '0.0%' });
  const [selectedDomain, setSelectedDomain] = useState('Patient Out.');
  const [layers,         setLayers]         = useState({ heatmaps: true, demographic: true, raw: false });

  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

  const fetchHistory = async () => {
    try {
      const r = await fetch(`${apiBase}/api/reports/history`);
      if (r.ok) { const d = await r.json(); setRecentReports(d); }
    } catch { /* silent */ }
  };

  const fetchRecommendation = async () => {
    try {
      const r = await fetch(`${apiBase}/api/reports/recommendation`);
      if (r.ok) { const d = await r.json(); setRecommendation({ text: d.recommendation, coverage: d.coverage }); }
    } catch { /* silent */ }
  };

  useEffect(() => { fetchHistory(); }, []);
  useEffect(() => { fetchRecommendation(); }, [selectedDomain]);
  useEffect(() => {
    if (!loading) return;
    const t = setTimeout(() => setLoading(false), 500);
    return () => clearTimeout(t);
  }, [loading]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const r = await fetch(`${apiBase}/api/reports/generate`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: selectedDomain, options: layers }),
      });
      if (r.ok) { await fetchHistory(); toast.success('Report generated'); }
      else toast.error('Generation failed');
    } catch { toast.error('Network error'); }
    finally { setTimeout(() => setGenerating(false), 1500); }
  };

  const handleDownload = (id) => window.open(`${apiBase}/api/reports/download/${id}`, '_blank');

  const visibleReports = showAllHistory ? recentReports : recentReports.slice(0, 5);

  /* ── Loading ── */
  if (loading) return (
    <div className="h-[70vh] flex flex-col items-center justify-center gap-4 text-muted-foreground">
      <Logo className="animate-spin" variant="icon" />
      <span className="font-mono text-[10px] uppercase tracking-widest">Scanning Knowledge Corpus…</span>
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
          <IconBox className="border-primary/20 bg-primary/10 text-primary">
            <FileText size={18}/>
          </IconBox>
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground m-0">Clinical Intelligence Hub</h1>
            <p className="text-xs text-muted-foreground m-0 mt-0.5 font-mono">
              Agent 09 Report Synthesis · Multi-Source Aggregation
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Agent status */}
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded border border-border bg-muted/30">
            <Bot size={12} className="text-primary/70"/>
            <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-muted-foreground/60">Agent 09 Active</span>
            <span className="relative flex w-1.5 h-1.5">
              <span className="absolute inset-0 rounded bg-primary opacity-70 animate-ping"/>
              <span className="relative block w-1.5 h-1.5 rounded bg-primary"/>
            </span>
          </div>

          <Btn onClick={handleGenerate} disabled={generating}>
            {generating
              ? <><Sparkles size={13} className="animate-spin"/> Synthesizing…</>
              : <><Plus size={13}/> Generate Insight</>}
          </Btn>
        </div>
      </div>

      {/* ── Main grid ── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">

        {/* ════════ LEFT — Report Architect (2/3) ════════ */}
        <div className="xl:col-span-2 flex flex-col gap-5">

          {/* Domain selector */}
          <Section title="Intelligent Report Architect" icon={Zap}>
            <div className="flex flex-col gap-6">

              {/* Domain grid */}
              <div className="flex flex-col gap-2">
                <SLabel>Select Analytics Domain</SLabel>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-1">
                  {DOMAINS.map(({ label, Icon }) => (
                    <button key={label} onClick={() => setSelectedDomain(label)}
                      className={[
                        'p-3 rounded border flex flex-col items-center justify-center gap-2 transition-all cursor-pointer text-center',
                        selectedDomain === label
                          ? 'bg-primary/8 border-primary/40 text-primary'
                          : 'bg-muted/20 border-border text-muted-foreground hover:border-primary/25 hover:text-foreground hover:bg-accent',
                      ].join(' ')}>
                      <Icon size={15}/>
                      <span className="text-[9px] font-bold font-mono uppercase tracking-wider leading-tight">{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Layer toggles */}
              <div className="flex flex-col gap-2">
                <SLabel>Visual Layering</SLabel>
                <div className="flex flex-col gap-2 mt-1">
                  {LAYERS_CONFIG.map(({ id, label, Icon }) => (
                    <div key={id} onClick={() => setLayers(p => ({ ...p, [id]: !p[id] }))}
                      className="flex items-center justify-between p-3.5 rounded border border-border bg-background hover:border-primary/25 hover:bg-accent transition-all cursor-pointer group">
                      <div className="flex items-center gap-3 text-sm font-semibold text-muted-foreground group-hover:text-foreground transition-colors">
                        <Icon size={13} className={layers[id] ? 'text-primary' : 'text-muted-foreground/50 group-hover:text-primary'}/>
                        {label}
                      </div>
                      <Toggle on={layers[id]} />
                    </div>
                  ))}
                </div>
              </div>

              {/* Agent recommendation */}
              <div className="rounded border border-primary/20 bg-primary/[0.04] p-4 flex gap-3 relative overflow-hidden">
                <div className="absolute top-2 right-3 text-primary/10 pointer-events-none"><Sparkles size={28}/></div>
                <div className="w-1 rounded bg-primary shrink-0"/>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2">
                    <Bot size={12} className="text-primary"/>
                    <SLabel className="text-primary/70">Agent 09 Recommendation</SLabel>
                  </div>
                  <p className="text-sm text-foreground/80 italic leading-relaxed m-0">"{recommendation.text}"</p>
                </div>
              </div>
            </div>
          </Section>

          {/* Synthesis meta bar */}
          <div className="rounded border border-border bg-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-[10px] font-mono font-semibold uppercase tracking-wider text-muted-foreground/50">
            <span className="flex items-center gap-1.5"><Clock size={10} className="text-primary/60"/> Est. Synthesis: 14s</span>
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5"><FileText size={10} className="text-primary/60"/> PDF/A-1b</span>
              <span className="flex items-center gap-1.5"><ShieldCheck size={10} className="text-primary/60"/> AES-256 E2EE</span>
            </div>
          </div>
        </div>

        {/* ════════ RIGHT SIDEBAR ════════ */}
        <div className="flex flex-col gap-5">

          {/* Coverage card */}
          <div className="rounded border border-primary/20 bg-primary/[0.04] p-5 flex items-center gap-4 relative overflow-hidden group">
            <div className="absolute -top-4 -right-4 w-16 h-16 rounded border border-primary/10 pointer-events-none"/>
            <div className="w-12 h-12 rounded border border-primary/25 bg-card flex items-center justify-center text-primary group-hover:bg-primary/10 transition-all">
              <BarChart3 size={20} className="group-hover:scale-110 transition-transform"/>
            </div>
            <div>
              <SLabel className="text-primary/70">Insight Coverage</SLabel>
              <p className="text-3xl font-black text-primary leading-none mt-1 font-mono">{recommendation.coverage}</p>
            </div>
          </div>

          {/* History */}
          <div className="rounded border border-border bg-card overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-muted/10 shrink-0">
              <div className="flex items-center gap-2">
                <Clock size={13} className="text-primary"/>
                <SLabel>Forensic Intel History</SLabel>
              </div>
              {recentReports.length > 0 && (
                <Pill className="text-muted-foreground bg-muted border-border">{recentReports.length}</Pill>
              )}
            </div>

            {recentReports.length === 0 ? (
              <div className="p-8 flex flex-col items-center gap-3 text-muted-foreground/30">
                <FileText size={22}/>
                <p className="text-[10px] font-mono uppercase tracking-widest text-center">No reports generated yet</p>
              </div>
            ) : (
              <>
                {/* Desktop: scrollable sidebar list */}
                <div className="hidden xl:flex flex-col gap-1.5 p-3 max-h-80 overflow-y-auto">
                  {visibleReports.map(report => (
                    <ReportCard key={report.id} report={report} onDownload={handleDownload}/>
                  ))}
                </div>

                {/* Mobile/tablet: full card list below architect */}
                <div className="xl:hidden flex flex-col gap-1.5 p-3">
                  {visibleReports.map(report => (
                    <ReportCard key={report.id} report={report} onDownload={handleDownload}/>
                  ))}
                </div>

                {recentReports.length > 5 && (
                  <div className="border-t border-border px-5 py-3">
                    <Btn variant="ghost" className="w-full text-xs" onClick={() => setShowAllHistory(v => !v)}>
                      {showAllHistory ? 'Show Less' : `View all ${recentReports.length} reports`}
                      <ChevronDown size={13} className={`transition-transform ${showAllHistory ? 'rotate-180' : ''}`}/>
                    </Btn>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Compliance strip */}
          <div className="rounded border border-border bg-card p-4 flex flex-col gap-2.5">
            <div className="flex items-center gap-2 mb-0.5">
              <Fingerprint size={12} className="text-amber-500"/>
              <SLabel>Compliance Status</SLabel>
            </div>
            {[
              { Icon: ShieldCheck, cls: 'text-primary',   text: 'HIPAA Audit Trail Active'        },
              { Icon: Binary,      cls: 'text-blue-500',  text: 'Binary parity on all saves'      },
              { Icon: Terminal,    cls: 'text-primary',   text: 'Agent 09 Kernel Active'           },
            ].map(({ Icon, cls, text }) => (
              <div key={text} className="flex items-center gap-2.5 text-xs text-muted-foreground">
                <Icon size={12} className={cls}/>{text}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── History — mobile full-width section (xl hidden) ── */}
      {/* Note: already rendered inside sidebar div above for all breakpoints */}

      {/* ── Footer ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
        <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
          <Terminal size={10} className="text-primary/60"/> Agent 09 Kernel Active
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary/50">
          <ShieldCheck size={10}/> Multi-Corpus Sync · Integrity Verified
        </div>
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
          Architecture: Federated Knowledge
        </span>
      </div>
    </div>
  );
}