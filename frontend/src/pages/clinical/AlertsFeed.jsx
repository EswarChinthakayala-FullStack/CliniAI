import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Logo from '../../components/Logo';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import {
  Bell,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Activity,
  Zap,
  ShieldAlert,
  Check,
  Download,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';

/* ── Countdown Component ─────────────────────────────────────────────────── */
const AlertCountdown = ({ initialSeconds, onExpire }) => {
  const [seconds, setSeconds] = useState(initialSeconds);
  
  useEffect(() => {
    if (seconds <= 0) {
      if (onExpire) onExpire();
      return;
    }
    const timer = setInterval(() => {
      setSeconds(prev => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [seconds, onExpire]);

  if (seconds <= 0) return <span className="text-red-600 font-bold animate-pulse">EXPIRED</span>;

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  
  return (
    <span className={`ml-1 pl-2 border-l border-current/20 font-mono text-[10px] ${seconds < 30 ? 'text-red-500 animate-ping' : 'animate-pulse'}`}>
      {mm}:{ss}
    </span>
  );
};

/* ── type config ─────────────────────────────────────────────────────────── */
const TYPE = {
  critical: {
    bar:    'bg-red-500',
    badge:  'bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/10',
    btn:    'bg-red-500 hover:bg-red-400 text-white shadow-[0_0_12px_rgba(239,68,68,0.2)]',
    glow:   'hover:shadow-[0_0_0_1px_rgba(239,68,68,0.12),0_4px_20px_rgba(239,68,68,0.06)]',
  },
  warning: {
    bar:    'bg-amber-500',
    badge:  'bg-amber-500/10 text-amber-500 border-amber-500/20 hover:bg-amber-500/10',
    btn:    'bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shadow-none',
    glow:   'hover:shadow-[0_0_0_1px_rgba(245,158,11,0.12),0_4px_20px_rgba(245,158,11,0.06)]',
  },
  info: {
    bar:    'bg-emerald-500',
    badge:  'bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/10',
    btn:    'bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shadow-none',
    glow:   'hover:shadow-[0_0_0_1px_rgba(62,207,142,0.12),0_4px_20px_rgba(62,207,142,0.06)]',
  },
};

const FILTERS = ['all', 'critical', 'warning', 'info'];

export default function AlertsFeed() {
  const [alerts,  setAlerts]  = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter,  setFilter]  = useState('all');
  const [acked,   setAcked]   = useState(new Set());
  const [stats,   setStats]   = useState({ critical: 0, warning: 0, info: 0 });
  const [refreshing, setRefreshing] = useState(false);

  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
  const navigate = useNavigate();

  const fetchAlerts = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      // Per spec: GET /api/alerts/doctor/{id}
      // Using 'DR-CLINICAI' as a default if no auth context
      const res = await fetch(`${apiUrl}/api/clinical/alerts/doctor/DR-CLINICAI`);
      const data = await res.json();
      if (data.alerts) {
        setAlerts(data.alerts);
        setStats({
          critical: data.critical_count || 0,
          warning: data.warning_count || 0,
          info: data.info_count || 0,
        });
      }
    } catch (err) {
      console.error('Alert feed fetch error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiUrl]);

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(() => fetchAlerts(true), 15000); // Faster refresh for real-time vibe
    return () => clearInterval(interval);
  }, [fetchAlerts]);

  const acknowledge = async (alertId) => {
    setAcked(prev => new Set([...prev, alertId]));
    try {
      // Per spec: PUT /api/alerts/{id}/ack
      const response = await fetch(`${apiUrl}/api/clinical/alerts/${alertId}/ack`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ physician: 'Dr. Lyra Prime' })
      });
      if (response.ok) {
        toast.success(`Alert ${alertId.split('-')[0]} Acknowledged`, {
          description: "Response logged and secondary triage deactivated."
        });
      } else {
        throw new Error("Failed to sync with clinical server");
      }
    } catch (e) {
      console.error('Ack error:', e);
      toast.error("Acknowledgment Sync Failed");
    }
  };

  const filtered = alerts.filter(a => filter === 'all' || a.type === filter);
  const critPending = alerts.filter(a => a.type === 'critical' && !acked.has(a.id)).length;

  return (
    <div className="max-w-6xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500">
      <div className="gw-grid-bg" />
      <div className="gw-glow" />

      {/* ── Page header ─────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-7 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-3.5">
          <div className="relative">
            <div className="flex h-10 w-10 items-center justify-center rounded border border-red-500/20 bg-red-500/10 text-red-500 shadow-sm shadow-red-500/10">
              <Bell size={18} />
            </div>
            {critPending > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 border-2 border-white dark:border-zinc-950 text-[9px] font-bold text-white font-mono animate-pulse">
                {critPending}
              </span>
            )}
          </div>
          <div>
            <h1 className="text-[19px] font-bold tracking-tight leading-none mb-1 text-zinc-900 dark:text-zinc-50 font-sans uppercase">
              Emergency Command Feed
            </h1>
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400 font-medium italic">
              Real-time Vitals &bull; Triage &bull; Lab Anomalies
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => fetchAlerts(true)}
            disabled={refreshing}
            className="h-9 w-9 rounded text-zinc-400 hover:text-emerald-500 transition-colors"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          </Button>
          <div className="flex items-center gap-1 p-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
            {FILTERS.map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`
                  h-8 px-3 rounded text-[11px] font-bold font-mono uppercase tracking-wide transition-all
                  ${filter === f
                    ? f === 'critical' ? 'bg-red-500 text-white shadow-lg shadow-red-500/20'
                    : f === 'warning' ? 'bg-amber-500 text-zinc-950'
                    : f === 'info' ? 'bg-emerald-500 text-zinc-950'
                    : 'bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-900'
                    : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-200'}
                `}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          {loading ? (
            <div className="flex h-64 items-center justify-center">
               <ShieldAlert className="text-zinc-200 dark:text-zinc-800 animate-pulse" size={48} />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 rounded border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40">
              <CheckCircle2 size={32} className="text-emerald-500 mb-4" />
              <p className="text-[14px] font-bold text-zinc-900 dark:text-zinc-50 uppercase tracking-widest">System Nominal</p>
              <p className="text-zinc-400 text-[11px] font-mono mt-1">No active alerts detected in this sector.</p>
            </div>
          ) : (
            filtered.map(alert => {
              const t = TYPE[alert.type] ?? TYPE.info;
              const isAcked = acked.has(alert.id);
              return (
                <Card
                  key={alert.id}
                  className={`
                    group relative rounded border transition-all duration-300 overflow-hidden
                    ${isAcked ? 'opacity-40 grayscale-[0.5] border-transparent bg-zinc-50/50 dark:bg-zinc-900/30' : `border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 ${t.glow}`}
                  `}
                >
                  <div className={`absolute left-0 top-0 bottom-0 w-1 ${isAcked ? 'bg-zinc-300 dark:bg-zinc-800' : t.bar}`} />
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <Badge className={`rounded font-mono text-[9px] font-bold border px-1.5 h-4 pointer-events-none uppercase tracking-widest ${t.badge}`}>
                          {alert.type}
                        </Badge>
                        <span className="font-mono text-[10px] text-zinc-400 uppercase tracking-widest font-bold flex items-center gap-1.5">
                          <Activity size={10} /> {alert.source}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-zinc-400 font-bold flex items-center gap-1.5 grayscale group-hover:grayscale-0 transition-all">
                        <Clock size={11} /> {alert.time}
                      </span>
                    </div>

                    <div className="space-y-1 mb-6">
                      <div className="flex items-baseline justify-between gap-4">
                        <h3 className="text-[15px] font-bold text-zinc-900 dark:text-zinc-50 font-sans">{alert.title}</h3>
                        <p className="text-[12px] font-bold text-zinc-500 font-mono tracking-tighter shrink-0">{alert.patient}</p>
                      </div>
                      <p className="text-[13px] text-zinc-500 dark:text-zinc-400 font-medium leading-relaxed italic">
                        {alert.detail}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-zinc-100 dark:border-zinc-900">
                      <div className="flex items-center gap-2">
                        {alert.patient_id && (
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => navigate(`/clinical/patient/${alert.patient_id}`)}
                            className="h-8 rounded px-3 text-[11px] font-bold text-zinc-400 hover:text-emerald-500 hover:bg-emerald-500/5 uppercase tracking-widest"
                          >
                             Vital Map
                          </Button>
                        )}
                      </div>
                      
                      {isAcked ? (
                        <div className="flex items-center gap-1.5 text-emerald-500 font-mono text-[10px] font-bold uppercase tracking-wider">
                           Acknowledge Verified
                        </div>
                      ) : (
                        <Button
                          onClick={() => acknowledge(alert.id)}
                          className={`h-9 rounded px-5 gap-2 text-[11px] font-bold uppercase tracking-widest transition-all ${t.btn}`}
                        >
                          <Check size={14} strokeWidth={3} />
                          Acknowledge
                          {alert.deadline && !isAcked && <AlertCountdown initialSeconds={alert.deadline} />}
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>

        <div className="space-y-6">
          <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden">
            <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/60">
              <CardTitle className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest">Global Telemetry</CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: stats.critical, label: 'CRIT', color: 'text-red-500' },
                  { value: stats.warning, label: 'WARN', color: 'text-amber-500' },
                  { value: stats.info, label: 'INFO', color: 'text-emerald-500' },
                ].map(s => (
                  <div key={s.label} className="flex flex-col items-center justify-center p-3 rounded border border-zinc-100 dark:border-zinc-900 bg-zinc-50/40 dark:bg-zinc-900/40">
                    <span className={`text-2xl font-black font-mono leading-none ${s.color}`}>{s.value}</span>
                    <span className="text-[9px] font-bold text-zinc-400 mt-1 uppercase">{s.label}</span>
                  </div>
                ))}
              </div>
              <Button variant="outline" className="w-full h-10 rounded text-[11px] font-bold uppercase tracking-[0.2em] border-zinc-200 dark:border-zinc-800 hover:bg-emerald-500 hover:text-zinc-950 hover:border-emerald-500 transition-all">
                 Forensic PDF Audit
              </Button>
            </CardContent>
          </Card>

          <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden">
            <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/60">
              <CardTitle className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest">Sentinel Clusters</CardTitle>
            </CardHeader>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-900">
               {[
                 { id: '01', name: 'Neural Triage', status: 'SYNCHRONIZED' },
                 { id: '03', name: 'Vital Monitor', status: 'MONITORING' },
                 { id: '10', name: 'Alert Dispatch', status: 'READY' },
               ].map(node => (
                 <div key={node.id} className="p-4 flex items-center justify-between hover:bg-zinc-50/50 dark:hover:bg-zinc-900/50 transition-colors cursor-pointer">
                    <div className="flex items-center gap-3">
                       <div className="h-7 w-7 rounded border border-emerald-500/20 bg-emerald-500/10 flex items-center justify-center text-[10px] font-bold text-emerald-500 font-mono">
                          {node.id}
                       </div>
                       <p className="text-[12px] font-bold text-zinc-700 dark:text-zinc-300">{node.name}</p>
                    </div>
                    <Badge variant="outline" className="font-mono text-[8px] border-emerald-500/20 bg-emerald-500/5 text-emerald-500 h-4 px-1">{node.status}</Badge>
                 </div>
               ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}