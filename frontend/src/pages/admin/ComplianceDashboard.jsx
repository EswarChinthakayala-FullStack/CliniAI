import React, { useState, useEffect } from 'react';
import {
  ShieldCheck, Lock, FileText, CheckCircle2, AlertCircle, Zap, Globe,
  ExternalLink, ChevronRight, Loader2, ShieldAlert, Binary, Fingerprint,
  Download, Activity, Terminal,
} from 'lucide-react';
import Logo from '../../components/Logo';
import { toast } from 'sonner';

/* ═══════════════════════════════════════════════════════════
   COMPLIANCE DASHBOARD — Agent 11 Sentinel
   Supabase theme · dark/light auto · only `rounded`
   Responsive: mobile-first stacked → lg 3-col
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

const Btn = ({ variant = 'primary', size = 'md', children, onClick, loading: busy, disabled, className = '' }) => {
  const s = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-5 text-sm' };
  const v = {
    primary: 'bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:shadow-[0_0_0_3px_hsl(var(--primary)/0.2)]',
    outline: 'bg-transparent text-foreground border-border hover:bg-accent hover:border-primary/30',
    ghost:   'bg-transparent text-muted-foreground border-transparent hover:bg-accent hover:text-foreground',
  };
  return (
    <button onClick={onClick} disabled={disabled || busy}
      className={`inline-flex items-center justify-center gap-1.5 rounded border font-semibold transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${s[size]} ${v[variant]} ${className}`}>
      {busy ? <Loader2 size={13} className="animate-spin"/> : children}
    </button>
  );
};

/* ── Compliance status colour ── */
const compCls = (s) =>
  s === 'COMPLIANT'
    ? { pill: 'text-primary bg-primary/10 border-primary/20',   bar: 'bg-primary',   val: 'text-foreground' }
    : { pill: 'text-amber-500 bg-amber-500/10 border-amber-500/20', bar: 'bg-amber-500', val: 'text-foreground' };

/* ── Audit log row icon ── */
const LogIcon = ({ action }) => {
  if (action?.includes('ACCESS'))  return <Fingerprint size={13}/>;
  if (action?.includes('REBOOT'))  return <Activity size={13}/>;
  return <ShieldCheck size={13}/>;
};

/* ════════════════════════════════════════════════════════════
   MAIN
════════════════════════════════════════════════════════════ */
export default function ComplianceDashboard() {
  const [loading,      setLoading]      = useState(true);
  const [data,         setData]         = useState(null);
  const [runningAudit, setRunningAudit] = useState(false);

  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

  const fetchCompliance = async () => {
    try {
      const r = await fetch(`${apiBase}/api/admin/compliance`);
      if (!r.ok) throw new Error();
      setData(await r.json());
    } catch { toast.error('Agent 11: Compliance Shard Desync'); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchCompliance(); const iv = setInterval(fetchCompliance, 60000); return () => clearInterval(iv); }, []);

  const handleManualAudit = async () => {
    setRunningAudit(true);
    toast.promise(
      fetch(`${apiBase}/api/admin/compliance/audit`, { method: 'POST' })
        .then(r => { if (!r.ok) throw new Error(); return r.json(); })
        .then(async res => { await fetchCompliance(); return res; }),
      { loading: 'Agent 11: Re-scanning Clinical Nodes…', success: d => `${d.message}`, error: 'Sentinel Handshake Failed' }
    );
    setRunningAudit(false);
  };

  const handleExport = () => {
    if (!data) return;
    toast.promise(
      new Promise(res => {
        const h = ['Framework', 'Score', 'Status', 'Controls'];
        const rows = data.frameworks.map(f => [f.label, `${f.value}%`, f.status, `${f.active_controls}/${f.total_controls}`]);
        const csv  = [h, ...rows].map(r => r.join(',')).join('\n');
        const a    = document.createElement('a');
        a.href     = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        a.download = `CLINICAI_COMPLIANCE_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        setTimeout(res, 800);
      }),
      { loading: 'Serialising Security Posture…', success: 'Compliance Shards Exported', error: 'Archival Failed' }
    );
  };

  /* Loading */
  if (loading || !data) return (
    <div className="h-[70vh] flex flex-col items-center justify-center gap-4 text-muted-foreground">
      <Logo className="animate-spin" variant="icon" />
      <span className="font-mono text-[10px] uppercase tracking-widest">Reconciling Security Shards…</span>
    </div>
  );

  return (
    <div className="w-full max-w-6xl overflow-hidden mx-auto pb-16 flex flex-col gap-6 au">
      <style>{`@keyframes fade-in{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}.au{animation:fade-in 0.4s ease both;}`}</style>
      <div className="gw-grid-bg" />
      <div className="gw-glow" />
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
        <div className="flex items-center gap-3">
          <IconBox className="border-primary/20 bg-primary/10 text-primary">
            <ShieldCheck size={18}/>
          </IconBox>
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground m-0">Trust & Compliance</h1>
            <p className="text-xs text-muted-foreground m-0 mt-0.5 font-mono">Agent 11 Sentinel · Real-time Monitoring</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Btn variant="outline" size="sm" onClick={handleExport}>
            <Download size={12}/> Full Export
          </Btn>
          <Btn size="sm" loading={runningAudit} onClick={handleManualAudit}>
            <Zap size={12}/> Run Manual Audit
          </Btn>
        </div>
      </div>

      {/* ════════ TOP — Score + Frameworks ════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Score card */}
        <div className="lg:col-span-1 rounded border border-primary/20 bg-primary/[0.04] p-8 flex flex-col items-center justify-center text-center relative overflow-hidden group">
          <div className="absolute -top-12 -right-12 text-primary/5 pointer-events-none group-hover:opacity-50 transition-opacity">
            <Lock size={160}/>
          </div>
          <div className="relative z-10 flex flex-col items-center gap-4 w-full">
            <div className="text-[68px] font-black tracking-tighter text-primary leading-none">{data.score}</div>
            <div className="flex flex-col gap-1 text-center">
              <SLabel className="text-primary/60">Security Posture Score</SLabel>
              <p className="text-[11px] text-muted-foreground/60 italic m-0">Verified by multi-vector risk analysis</p>
            </div>
            <div className="w-full flex flex-col gap-2">
              <div className="h-1.5 w-full bg-border rounded overflow-hidden">
                <div className="h-full bg-primary rounded transition-all duration-700" style={{ width: data.score }}/>
              </div>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <Pill className="text-primary bg-primary/10 border-primary/25">{data.rating}</Pill>
                <Pill className="text-muted-foreground bg-muted border-border">{data.status}</Pill>
              </div>
            </div>
          </div>
        </div>

        {/* Framework cards — 2×2 grid on md+, 1-col on mobile */}
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {data.frameworks.map(cat => {
            const cc = compCls(cat.status);
            return (
              <div key={cat.id}
                className="rounded border border-border bg-card p-5 flex flex-col gap-4 hover:border-primary/20 transition-all cursor-pointer group">
                <div className="flex items-center justify-between gap-2">
                  <SLabel className="group-hover:text-primary/70 transition-colors">{cat.label}</SLabel>
                  <Pill className={cc.pill}>{cat.status}</Pill>
                </div>
                <div className="flex items-baseline gap-2 mt-auto">
                  <span className="text-3xl font-black tracking-tighter text-foreground leading-none">{cat.value}%</span>
                  <span className="text-[9px] font-mono font-bold text-muted-foreground/40 uppercase tracking-wider">
                    {cat.active_controls} / {cat.total_controls} controls
                  </span>
                </div>
                <div className="h-1.5 w-full bg-border rounded overflow-hidden">
                  <div className={`h-full rounded transition-all duration-700 ${cc.bar}`} style={{ width: `${cat.value}%` }}/>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ════════ BOTTOM — Stats + Logs ════════ */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">

        {/* Infrastructure stats */}
        <div className="rounded border border-border bg-card p-5 flex flex-col gap-5">
          <div className="flex items-center gap-2">
            <Globe size={13} className="text-primary"/>
            <SLabel>Clinical Infrastructure Stats</SLabel>
          </div>

          {/* Stats grid — 2×2 on all sizes */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Identities',   val: data.stats.active_identities, Icon: Fingerprint },
              { label: 'Uptime',       val: data.stats.shard_health,       Icon: Activity    },
              { label: 'Last Pen-Test',val: data.stats.last_pen_test,      Icon: Lock        },
              { label: 'Next Audit',   val: data.stats.next_audit,         Icon: ShieldAlert },
            ].map(({ label, val, Icon }) => (
              <div key={label}
                className="p-3 rounded border border-border bg-background hover:border-primary/15 transition-all flex flex-col gap-2">
                <Icon size={13} className="text-muted-foreground/30"/>
                <div>
                  <p className="text-base font-black text-foreground m-0 leading-tight tracking-tight">{val}</p>
                  <SLabel className="mt-0.5">{label}</SLabel>
                </div>
              </div>
            ))}
          </div>

          <Btn variant="outline" size="sm" className="w-full mt-auto">
            Infrastructure Map <ChevronRight size={12}/>
          </Btn>
        </div>

        {/* Sentinel compliance logs */}
        <div className="xl:col-span-2 rounded border border-border bg-card overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-muted/10">
            <div className="flex items-center gap-2">
              <Terminal size={13} className="text-primary"/>
              <SLabel>Sentinel Compliance Logs</SLabel>
            </div>
            <Pill className="text-primary bg-primary/10 border-primary/20">Agent 11 Active</Pill>
          </div>

          {/* ── Mobile: log cards (sm hidden) ── */}
          <div className="flex flex-col divide-y divide-border sm:hidden">
            {(data.recent_logs || []).slice(0, 6).map((l, i) => {
              const isOk = l.outcome === 'success';
              return (
                <div key={i} className="p-4 flex gap-3 hover:bg-muted/10 transition-colors">
                  <div className="w-8 h-8 rounded border border-border bg-muted flex items-center justify-center text-muted-foreground shrink-0 mt-0.5">
                    <LogIcon action={l.action}/>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-foreground m-0 truncate">{l.action} — {l.entity}</p>
                    <p className="text-[10px] font-mono text-muted-foreground/50 m-0 mt-0.5 uppercase">{l.timestamp}</p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className={`w-1.5 h-1.5 rounded ${isOk ? 'bg-primary' : 'bg-destructive'}`}/>
                      <Pill className={isOk ? 'text-primary bg-primary/10 border-primary/20' : 'text-destructive bg-destructive/10 border-destructive/20'}>
                        {l.outcome}
                      </Pill>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── Desktop: compact rows (hidden on mobile) ── */}
          <div className="hidden sm:flex flex-col divide-y divide-border flex-1">
            {(data.recent_logs || []).slice(0, 6).map((l, i) => {
              const isOk = l.outcome === 'success';
              return (
                <div key={i} className="flex items-center justify-between px-5 py-3.5 hover:bg-muted/10 transition-colors group">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded border border-border bg-muted flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:border-primary/20 group-hover:bg-primary/8 transition-all shrink-0">
                      <LogIcon action={l.action}/>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground m-0 truncate max-w-[200px]">
                        {l.action} — {l.entity}
                      </p>
                      <p className="text-[9px] font-mono text-muted-foreground/40 m-0 mt-0.5 uppercase">
                        {l.timestamp?.split(' ').slice(1).join(' ')}
                      </p>
                    </div>
                  </div>
                  <Pill className={isOk
                    ? 'text-primary bg-primary/10 border-primary/20'
                    : 'text-destructive bg-destructive/10 border-destructive/20'
                  }>{l.outcome}</Pill>
                </div>
              );
            })}
          </div>

          {/* Show more if many logs */}
          {(data.recent_logs?.length || 0) > 6 && (
            <div className="px-5 py-3 border-t border-border bg-muted/10">
              <button className="text-[10px] font-bold font-mono text-muted-foreground hover:text-primary transition-colors cursor-pointer bg-transparent border-none p-0 uppercase tracking-wide flex items-center gap-1">
                View all {data.recent_logs.length} events <ChevronRight size={11}/>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Footer ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
        <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
          <Loader2 size={9} className="animate-spin text-primary/60"/> Agent 11 Integrity Hash:
          <span className="text-primary/70">VALID</span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary/50">
          <Fingerprint size={9}/> BAA Signed · HIPAA Compliant
        </div>
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40 flex items-center gap-1">
          <Binary size={9}/> Architecture: Hardened Shards
        </span>
      </div>
    </div>
  );
}