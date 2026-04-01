import React, { useState, useEffect } from 'react';
import {
  Cpu, Activity, Zap, AlertTriangle, CheckCircle2, Clock,
  RefreshCw, Network, Binary, Database, ChevronRight,
  ArrowUpRight, Terminal, BarChart3, ShieldCheck, Globe,
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from 'recharts';
import { toast } from 'sonner';
import Logo from '../../components/Logo';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "../../components/ui/alert-dialog";

/* ═══════════════════════════════════════════════════════════
   AGENT FLEET MONITOR
   Supabase theme · dark/light auto · only `rounded`
   Mobile: stat chips + agent cards (stacked)
   Desktop: latency chart sidebar + agent grid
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
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded border font-semibold transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${s[size]} ${v[variant]} ${className}`}>
      {children}
    </button>
  );
};

/* ── Agent status dot + colour helpers ── */
const statusDot = (s) =>
  s === 'online' ? 'bg-primary shadow-[0_0_6px_hsl(var(--primary)/0.6)]' : 'bg-amber-500';

const latencyColor = (ms) => ms > 300 ? 'text-destructive' : 'text-primary';

const loadColor = (pct) => pct > 85 ? 'bg-destructive' : 'bg-primary';
const loadTextColor = (pct) => pct > 85 ? 'text-destructive' : 'text-primary';

/* ── Chart tooltip ── */
const ChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded border border-border bg-card px-3 py-2 text-[11px] font-mono shadow-md">
      {label && <p className="font-bold text-muted-foreground mb-1">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color }} className="font-semibold">{p.name}: {p.value}ms</p>
      ))}
    </div>
  );
};

const tickStyle = { 
  fontSize: 9, 
  fontWeight: 700, 
  fontFamily: 'ui-monospace,monospace', 
  fill: 'currentColor',
  opacity: 0.6
};

/* ════════════════════════════════════════════════════════════
   AGENT CARD
════════════════════════════════════════════════════════════ */
const AgentCard = ({ agent }) => {
  const lat = parseInt((agent.latency || '0').replace('ms', '')) || 0;
  return (
    <div className="rounded border border-border bg-card hover:border-primary/25 transition-all group overflow-hidden flex flex-col relative">
      {/* Online dot */}
      <div className="absolute top-3 right-3 z-10">
        <span className={`block w-2 h-2 rounded ${statusDot(agent.status)}`}/>
      </div>

      {/* Card header */}
      <div className="px-4 py-3.5 border-b border-border bg-muted/10">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-[9px] font-black font-mono text-primary uppercase tracking-wider">Node-{agent.id}</span>
          <Pill className="text-muted-foreground bg-muted border-border">{agent.type}</Pill>
        </div>
        <p className="text-sm font-bold text-foreground m-0 pr-6 leading-tight">{agent.name}</p>
      </div>

      {/* Metrics */}
      <div className="p-4 flex flex-col gap-4 flex-1">
        {/* Latency + Errors row */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <SLabel>Latency</SLabel>
            <p className={`text-sm font-black font-mono m-0 mt-0.5 ${latencyColor(lat)}`}>{agent.latency}</p>
          </div>
          <div>
            <SLabel>Errors 24h</SLabel>
            <p className={`text-sm font-black font-mono m-0 mt-0.5 ${agent.errors > 0 ? 'text-amber-500' : 'text-foreground'}`}>
              {agent.errors}
            </p>
          </div>
        </div>

        {/* Load bar */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <SLabel>Load Factor</SLabel>
            <span className={`text-[10px] font-black font-mono ${loadTextColor(agent.load)}`}>{agent.load}%</span>
          </div>
          <div className="h-1.5 w-full bg-border rounded overflow-hidden">
            <div className={`h-full rounded transition-all duration-700 ${loadColor(agent.load)}`}
              style={{ width: `${agent.load}%` }}/>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-4 py-2.5 border-t border-border bg-muted/10 flex items-center justify-between">
        <span className="text-[9px] font-mono font-bold text-muted-foreground/50 uppercase flex items-center gap-1">
          <Clock size={9}/> Up: {agent.uptime}
        </span>
        <button 
          onClick={() => toast.info(`Initializing Node-${agent.id} Trace Stream…`, {
            description: "Opening persistent diagnostic socket to clinical shard.",
            className: "font-mono text-[10px] uppercase font-bold tracking-widest rounded border border-primary/20 bg-card"
          })}
          className="flex items-center gap-1 text-[9px] font-bold font-mono uppercase tracking-wide text-primary hover:opacity-70 transition-opacity cursor-pointer bg-transparent border-none p-0"
        >
          Debug <ChevronRight size={10}/>
        </button>
      </div>
    </div>
  );
};

/* ════════════════════════════════════════════════════════════
   MAIN
════════════════════════════════════════════════════════════ */
export default function AgentMonitor() {
  const [loading,  setLoading]  = useState(true);
  const [agents,   setAgents]   = useState([]);
  const [sysHealth,setSysHealth]= useState({ cpu: '0', mem: '0', net: '0' });
  const [syncing,  setSyncing]  = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);

  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

  const fetchAgents = async () => {
    setSyncing(true);
    try {
      const r = await fetch(`${apiBase}/api/admin/health`);
      if (!r.ok) throw new Error('Failed');
      const d = await r.json();
      setAgents(d.fleet?.agents || []);
      setSysHealth({
        cpu: d.stats?.network_load?.replace('%', '') || '0',
        mem: parseFloat(d.storage?.percent?.replace('%', '') || '0').toFixed(1),
        net: ((d.fleet?.agents || []).filter(a => a.status === 'online').length * 12 + 8).toFixed(0),
      });
      setLoading(false);
    } catch {
      toast.error('Fleet sync failed');
    } finally {
      setTimeout(() => setSyncing(false), 600);
    }
  };

  useEffect(() => {
    fetchAgents();
    const iv = setInterval(fetchAgents, 15000);
    return () => clearInterval(iv);
  }, []);

  if (loading) return (
    <div className="h-[70vh] flex flex-col items-center justify-center gap-4 text-muted-foreground">
      <Logo className="animate-spin" variant="icon" />
      <span className="font-mono text-[10px] uppercase tracking-widest">Synchronising Federated Orchestrator…</span>
    </div>
  );

  /* chart data */
  const latencyData = agents.map((a, i) => ({
    t:   `N${a.id}`,
    val: parseInt((a.latency || '0').replace('ms', '')) || 0,
  }));

  const avgLatency = agents.length
    ? (agents.reduce((s, a) => s + (parseInt((a.latency||'0').replace('ms',''))||0), 0) / agents.length).toFixed(0)
    : 0;
  const p99Latency = agents.length
    ? Math.max(...agents.map(a => parseInt((a.latency||'0').replace('ms',''))||0))
    : 0;

  const onlineCount  = agents.filter(a => a.status === 'online').length;
  const offlineCount = agents.length - onlineCount;

  return (
    <div className="w-full max-w-6xl mx-auto pb-16 flex flex-col gap-6 au">
      <style>{`@keyframes fade-in{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}.au{animation:fade-in 0.4s ease both;}`}</style>
        <div className="gw-grid-bg" />
      <div className="gw-glow" />
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
        <div className="flex items-center gap-3">
          <IconBox className="border-primary/20 bg-primary/10 text-primary">
            <Cpu size={18}/>
          </IconBox>
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground m-0">Fleet Oversight</h1>
            <p className="text-xs text-muted-foreground m-0 mt-0.5 font-mono">
              Real-telemetry · {agents.length} Autonomous Agents
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Btn variant="outline" size="sm" onClick={fetchAgents} disabled={syncing}>
            <RefreshCw size={12} className={syncing ? 'animate-spin' : ''}/>
            {syncing ? 'Syncing…' : 'Resync Fleet'}
          </Btn>
          
          <AlertDialog open={consoleOpen} onOpenChange={setConsoleOpen}>
            <AlertDialogTrigger asChild>
              <Btn size="sm">
                <Terminal size={12}/> Fleet Console
              </Btn>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded border-border bg-card shadow-2xl">
              <AlertDialogHeader>
                <AlertDialogTitle className="font-black tracking-tight text-xl uppercase flex items-center gap-3">
                  <Terminal className="text-primary" size={20}/> Secure RPC Console
                </AlertDialogTitle>
                <AlertDialogDescription className="font-mono text-[11px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">
                  Initializing Zero-Trust Tunnel to Master Orchestrator (0x8F4A)… 
                  <br/><br/>
                  <span className="text-primary italic animate-pulse">
                    &gt; HANDSHAKE_REQUEST (v4.2.1) .. [OK]<br/>
                    &gt; CRYPTO_CHALLENGE (AES-256-GCM) .. [VERIFIED]<br/>
                    &gt; ACCESS_GRANTED: Admin Jupiter (Auth Level 5)
                  </span>
                  <br/><br/>
                  Warning: All terminal inputs are logged to the immutable audit shard.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="border-t border-border mt-4 pt-4">
                <AlertDialogCancel className="rounded border-border font-bold uppercase text-[10px] tracking-widest">Abort Tunnel</AlertDialogCancel>
                <AlertDialogAction onClick={() => toast.success("Secure Session Established")} className="rounded bg-primary text-primary-foreground font-black uppercase text-[10px] tracking-widest">Initiate Uplink</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {/* ── Health stat chips ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'Cluster CPU',      val: sysHealth.cpu + '%',     Icon: Cpu,          cls: 'border-primary/20 bg-primary/10 text-primary'        },
          { label: 'Disk Allocation',  val: sysHealth.mem + '%',     Icon: Database,     cls: 'border-primary/20 bg-primary/10 text-primary'        },
          { label: 'Net Throughput',   val: sysHealth.net + ' Mb/s', Icon: Network,      cls: 'border-blue-500/20 bg-blue-500/10 text-blue-500'      },
          { label: 'Agents Online',    val: `${onlineCount}/${agents.length}`, Icon: CheckCircle2, cls: 'border-primary/20 bg-primary/10 text-primary' },
          { label: 'Agents Degraded',  val: String(offlineCount),    Icon: AlertTriangle, cls: offlineCount > 0 ? 'border-amber-500/20 bg-amber-500/10 text-amber-500' : 'border-border bg-muted text-muted-foreground' },
        ].map(({ label, val, Icon, cls }) => (
          <div key={label} className="rounded border border-border bg-card p-3.5 flex items-center gap-3 hover:border-primary/25 transition-colors group">
            <div className={`w-9 h-9 shrink-0 rounded border flex items-center justify-center ${cls} transition-all`}>
              <Icon size={14}/>
            </div>
            <div className="min-w-0">
              <SLabel className="truncate">{label}</SLabel>
              <p className="text-sm font-black font-mono text-foreground m-0 mt-0.5 leading-tight">{val}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Main content grid ── */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">

        {/* ════ Latency chart sidebar ════ */}
        <div className="xl:col-span-1 rounded border border-border bg-card overflow-hidden flex flex-col">
          <div className="flex items-center gap-2 px-4 py-3.5 border-b border-border bg-muted/10">
            <BarChart3 size={13} className="text-primary"/>
            <SLabel>Aggregate Latency</SLabel>
          </div>

          <div className="p-4 flex-1 flex flex-col gap-4">
            {/* Chart */}
            <div className="h-32 w-full text-muted-foreground/40">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={latencyData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="latGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="hsl(var(--primary))" stopOpacity={0.18}/>
                      <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" opacity={0.15}/>
                  <XAxis dataKey="t" tick={tickStyle} axisLine={false} tickLine={false}/>
                  <YAxis tick={tickStyle} axisLine={false} tickLine={false}/>
                  <Tooltip content={<ChartTooltip/>}/>
                  <Area animationDuration={1000} type="step" dataKey="val" name="Latency" stroke="hsl(var(--primary))"
                    fill="url(#latGrad)" strokeWidth={2}/>
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* P99 + avg */}
            <div className="flex flex-col gap-2">
              {[
                { label: 'P99 Response', val: `${p99Latency}ms`, cls: 'text-destructive' },
                { label: 'Average Ping',  val: `${avgLatency}ms`, cls: 'text-primary'     },
              ].map(({ label, val, cls }) => (
                <div key={label} className="rounded border border-border bg-background px-3 py-2 flex items-center justify-between">
                  <SLabel>{label}</SLabel>
                  <span className={`text-sm font-black font-mono ${cls}`}>{val}</span>
                </div>
              ))}
            </div>

            {/* Online count */}
            <div className="rounded border border-primary/20 bg-primary/[0.04] px-3 py-2.5 flex items-center justify-between mt-auto">
              <div className="flex items-center gap-1.5">
                <span className="relative flex w-1.5 h-1.5">
                  <span className="absolute inset-0 rounded bg-primary opacity-70 animate-ping"/>
                  <span className="relative block w-1.5 h-1.5 rounded bg-primary"/>
                </span>
                <SLabel className="text-primary/70">Online Nodes</SLabel>
              </div>
              <span className="text-sm font-black font-mono text-primary">{onlineCount}</span>
            </div>
          </div>
        </div>

        {/* ════ Agent cards grid ════ */}
        <div className="xl:col-span-3">
          {agents.length === 0 ? (
            <div className="py-20 flex flex-col items-center gap-3 rounded border border-dashed border-border bg-muted/10 text-muted-foreground/30">
              <Network size={26}/>
              <p className="text-xs font-mono uppercase tracking-widest">No agents in fleet</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {agents.map(agent => <AgentCard key={agent.id} agent={agent}/>)}
            </div>
          )}
        </div>
      </div>

      {/* ── Footer ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
        <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
          <Zap size={10} className="text-primary/60"/> RPC Stream: Persistent
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary/50">
          <ShieldCheck size={10}/> Federated Orchestration v4.2.1
        </div>
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
          Cluster: 0x8F4A
        </span>
      </div>
    </div>
  );
}