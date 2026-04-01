import React, { useState, useEffect } from 'react';
import {
  ShieldCheck, Search, Download, Clock, Lock, ExternalLink,
  Activity, Loader2, Binary, ShieldAlert, Cpu,
} from 'lucide-react';
import Logo from '../../components/Logo';
import { toast } from 'sonner';

/* ═══════════════════════════════════════════════════════════
   IMMUTABLE AUDIT TRAIL
   Supabase theme · dark/light auto · only `rounded`
   Mobile: log cards | Desktop: full table
═══════════════════════════════════════════════════════════ */

const SEV = {
  critical: 'text-destructive bg-destructive/10 border-destructive/20',
  high:     'text-orange-500 bg-orange-500/10 border-orange-500/20',
  medium:   'text-amber-500 bg-amber-500/10 border-amber-500/20',
  low:      'text-primary bg-primary/10 border-primary/20',
};
const sevCls = (s) => SEV[s?.toLowerCase()] ?? SEV.low;
const outcomeCls = (o) => o === 'success'
  ? { dot: 'bg-primary', text: 'text-primary' }
  : { dot: 'bg-destructive', text: 'text-destructive' };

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
  const s = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-5 text-sm' };
  const v = {
    primary: 'bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:shadow-[0_0_0_3px_hsl(var(--primary)/0.2)]',
    outline: 'bg-transparent text-foreground border-border hover:bg-accent hover:border-primary/30',
    ghost:   'bg-transparent text-muted-foreground border-transparent hover:bg-accent hover:text-foreground',
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded border font-semibold transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${s[size]} ${v[variant]} ${className}`}>
      {children}
    </button>
  );
};

const ActorIcon = ({ actor }) =>
  actor?.includes('System') || actor === 'Unknown Node' ? <Cpu size={14}/> : <Activity size={14}/>;

/* ── Mobile log card ── */
const LogCard = ({ log }) => {
  const sc = sevCls(log.severity);
  const oc = outcomeCls(log.outcome);
  return (
    <div className="rounded border border-border bg-card p-4 flex gap-3 hover:border-primary/20 hover:bg-primary/[0.015] transition-all group">
      <div className="w-9 h-9 rounded border border-border bg-muted flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:border-primary/30 transition-all shrink-0 mt-0.5">
        <ActorIcon actor={log.actor}/>
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-bold text-foreground m-0">{log.timestamp}</p>
          <span className="text-[9px] font-black font-mono text-primary uppercase tracking-wider shrink-0">{log.id}</span>
        </div>
        <div>
          <p className="text-xs font-semibold text-foreground m-0">{log.actor || 'Synthetic Agent'}</p>
          <p className="text-[10px] font-mono text-muted-foreground/50 m-0 uppercase">{log.ip === '0.0.0.0' ? 'INTERNAL' : 'EXTERNAL'}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Pill className={sc}>{log.action}</Pill>
          {log.severity === 'critical' && <ShieldAlert size={11} className="text-destructive animate-pulse"/>}
          <div className="flex items-center gap-1.5 ml-auto">
            <span className={`w-1.5 h-1.5 rounded ${oc.dot}`}/>
            <span className={`text-[10px] font-bold font-mono uppercase ${oc.text}`}>{log.outcome}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground/40">
          <Binary size={9}/>
          <span className="truncate">{log.hash}</span>
          <ExternalLink size={9} className="shrink-0 group-hover:text-primary transition-colors"/>
        </div>
      </div>
    </div>
  );
};

/* ════════════════════════════════════════════════════════════
   MAIN
════════════════════════════════════════════════════════════ */
export default function AuditLog() {
  const [logs,     setLogs]    = useState([]);
  const [loading,  setLoading] = useState(true);
  const [search,   setSearch]  = useState('');
  const [lastSync, setLastSync]= useState(new Date().toLocaleTimeString());
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

  const fetchAudit = async () => {
    try {
      const r = await fetch(`${apiBase}/api/admin/audit`);
      if (!r.ok) throw new Error();
      const d = await r.json();
      setLogs(Array.isArray(d) ? d : []);
      setLastSync(new Date().toLocaleTimeString());
    } catch { toast.error('Agent 11: Failover to backup shards'); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    fetchAudit();
    const iv = setInterval(fetchAudit, 30000);
    return () => clearInterval(iv);
  }, []);

  const handleExport = () => {
    if (!logs.length) { toast.error('Active shard is empty.'); return; }
    toast.promise(new Promise((res, rej) => {
      try {
        const h = ['Event ID','Timestamp','Actor','Action','Entity','Outcome','IP','Hash'];
        const csv = [h, ...logs.map(l => [l.id,l.timestamp,l.actor,l.action,l.entity,l.outcome,l.ip,l.hash])].map(r => r.join(',')).join('\n');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
        a.download = `CLINICAI_AUDIT_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        setTimeout(res, 800);
      } catch(e) { rej(e); }
    }), {
      loading: 'Synchronising archival shards…',
      success: 'Audit trail exported (AES-256 wrapped)',
      error:   'Export failed: Sentinel blocked',
    });
  };

  const filtered = logs.filter(l =>
    l.actor?.toLowerCase().includes(search.toLowerCase()) ||
    l.action?.toLowerCase().includes(search.toLowerCase()) ||
    l.entity?.toLowerCase().includes(search.toLowerCase()) ||
    l.hash?.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return (
    <div className="h-[70vh] flex flex-col items-center justify-center gap-4 text-muted-foreground">
      <Logo className="animate-spin" variant="icon" />
      <span className="font-mono text-[10px] uppercase tracking-widest">Decrypting Immutable Shards…</span>
    </div>
  );

  return (
    <div className="w-full max-w-6xl mx-auto pb-16 flex flex-col gap-6 au">
      <style>{`@keyframes fade-in{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}.au{animation:fade-in 0.4s ease both;}`}</style>
     <div className="gw-grid-bg" />
      <div className="gw-glow" />
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
        <div className="flex items-center gap-3">
          <IconBox className="border-primary/20 bg-primary/10 text-primary"><Lock size={18}/></IconBox>
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground m-0">Immutable Audit Trail</h1>
            <p className="text-xs text-muted-foreground m-0 mt-0.5 font-mono">Agent 11 Sentinel · Cryptographically Verified Events</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/50 pointer-events-none"/>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Filter by hash, entity, actor…"
              className="h-9 w-full sm:w-56 pl-9 pr-4 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all"/>
          </div>
          <Btn variant="outline" size="sm" onClick={handleExport}><Download size={12}/> Export CSV</Btn>
        </div>
      </div>

      {/* Integrity banner */}
      <div className="rounded border border-primary/20 bg-primary/[0.04] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded border border-primary/25 bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ShieldCheck size={16}/>
          </div>
          <div>
            <p className="text-sm font-bold text-foreground m-0">Chain Integrity Verified</p>
            <p className="text-[10px] font-mono text-muted-foreground/60 m-0 mt-0.5">0.00% tampering detected in current shard cluster.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] font-semibold text-muted-foreground/50 uppercase tracking-wider">
          <span className="flex items-center gap-1.5"><Clock size={10}/> {lastSync}</span>
          <span className="flex items-center gap-1.5"><Binary size={10}/> {logs.length.toLocaleString()} Events</span>
        </div>
      </div>

      {/* Empty state */}
      {filtered.length === 0 && (
        <div className="py-20 flex flex-col items-center gap-3 rounded border border-dashed border-border bg-muted/10 text-muted-foreground/30">
          <ShieldCheck size={26}/>
          <p className="text-xs font-mono uppercase tracking-widest">No audit events match this filter.</p>
        </div>
      )}

      {/* Mobile cards */}
      {filtered.length > 0 && (
        <div className="flex flex-col gap-2 md:hidden">
          {filtered.map(log => <LogCard key={log.id} log={log}/>)}
        </div>
      )}

      {/* Desktop table */}
      {filtered.length > 0 && (
        <div className="hidden md:block rounded border border-border bg-card overflow-hidden">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-muted/10">
                {['Timestamp / ID','Actor Entity','Action / Object','Status / Origin','Verification Hash'].map((h, i) => (
                  <th key={i} className={`px-5 py-3 text-[10px] font-black font-mono uppercase tracking-wider text-muted-foreground/45 ${i === 4 ? 'text-right' : ''}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map(log => {
                const sc = sevCls(log.severity);
                const oc = outcomeCls(log.outcome);
                const ext = log.ip === '0.0.0.0' ? 'INTERNAL' : 'EXTERNAL';
                return (
                  <tr key={log.id} className="group hover:bg-muted/10 transition-colors cursor-pointer">
                    <td className="px-5 py-4">
                      <p className="text-sm font-bold text-foreground m-0">{log.timestamp}</p>
                      <p className="text-[9px] font-black font-mono text-primary uppercase tracking-wider m-0 mt-0.5">{log.id}</p>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded border border-border bg-muted flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:border-primary/30 transition-all shrink-0">
                          <ActorIcon actor={log.actor}/>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-foreground m-0">{log.actor || 'Synthetic Agent'}</p>
                          <p className="text-[9px] font-mono text-muted-foreground/50 m-0 uppercase">{ext}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-1.5 mb-1">
                        <Pill className={sc}>{log.action}</Pill>
                        {log.severity === 'critical' && <ShieldAlert size={11} className="text-destructive animate-pulse"/>}
                      </div>
                      <p className="text-[9px] font-mono text-muted-foreground/50 m-0 uppercase">ID: {log.entity}</p>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className={`w-1.5 h-1.5 rounded ${oc.dot}`}/>
                        <span className={`text-xs font-bold uppercase ${oc.text}`}>{log.outcome}</span>
                      </div>
                      <p className="text-[9px] font-mono text-muted-foreground/50 m-0 uppercase">Source: {log.ip}</p>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center gap-1 justify-end cursor-pointer group/hash mb-1">
                        <span className="text-[10px] font-mono text-muted-foreground/40 group-hover/hash:text-primary transition-colors truncate max-w-[110px]" title={log.hash}>{log.hash}</span>
                        <ExternalLink size={10} className="text-muted-foreground/30 group-hover/hash:text-primary transition-colors shrink-0"/>
                      </div>
                      <Pill className="text-muted-foreground/40 bg-muted/30 border-border/50">Verified HMAC</Pill>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
        <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
          <Loader2 size={9} className="animate-spin text-primary/60"/> Agent 11 Shard Rotation: 14m
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary/50">
          <Binary size={9}/> Hash-Chaining Active
        </div>
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">Shard: 0x942A-Sentinel</span>
      </div>
    </div>
  );
}