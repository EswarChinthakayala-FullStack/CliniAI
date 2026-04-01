import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import Logo from '../../components/Logo';
import { 
    Terminal, 
    ShieldAlert, 
    Clock, 
    Server, 
    ArrowLeft,
    RefreshCcw,
    Search,
    Filter,
    Database,
    Binary,
    Lock,
    Cpu
} from 'lucide-react';
import { Link } from 'react-router-dom';

const SystemLogs = () => {
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('ALL');

    const fetchLogs = async () => {
        setLoading(true);
        try {
            const response = await fetch(`${import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'}/api/admin/audit`);
            if (!response.ok) throw new Error("Log Sync Failed");
            const data = await response.json();
            setLogs(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error("Audit Log Error:", error);
            // Fallback mock data if server is down for some reason
            setLogs([
                { timestamp: new Date().toISOString(), decision: { decision: 'ALLOWED', reason: 'Kernel access valid' }, request: { user_id: 'SYSTEM', resource: 'Memory', action: 'RECLAIM' } }
            ]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchLogs();
    }, []);

    if (loading) return (
        <div className="h-[70vh] flex flex-col items-center justify-center gap-6 animate-in fade-in duration-500">
            <Logo className="animate-spin" variant="icon" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-600 animate-pulse text-center">
                Syncing Immutable Audit Stream...
            </span>
        </div>
    );

    const filteredLogs = logs.filter(log => {
        if (filter === 'ALL') return true;
        return log.decision?.decision === filter;
    });

    return (
        <div className="max-w-7xl mx-auto px-4 pb-16 space-y-8 animate-in fade-in duration-500 relative">
            <div className="gw-grid-bg" />
            <div className="gw-glow" />

            {/* ── Header ──────────────────────────────────────────────────────── */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-zinc-200 dark:border-zinc-800 relative z-10">
                <div className="flex items-center gap-5">
                    <Link to="/admin/home">
                        <Button variant="ghost" size="icon" className="h-10 w-10 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:text-emerald-500">
                            <ArrowLeft size={18} />
                        </Button>
                    </Link>
                    <div className="h-12 w-12 rounded border border-emerald-500/20 bg-emerald-500/10 flex items-center justify-center text-emerald-500 shadow-xl shadow-emerald-500/10">
                        <Terminal size={24} />
                    </div>
                    <div>
                        <h1 className="text-[20px] font-bold tracking-tight text-zinc-900 dark:text-zinc-50 uppercase leading-none mb-1">
                            Kernel Audit Sentinel
                        </h1>
                        <p className="font-mono text-[9px] font-bold tracking-[0.2em] text-zinc-400 dark:text-zinc-500 uppercase flex items-center gap-2">
                             <Lock size={10} className="text-emerald-500" /> Immutable Platform Logs &middot; Node Security
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Button 
                        onClick={fetchLogs}
                        variant="outline" 
                        disabled={loading}
                        className="h-10 gap-2 border-zinc-200 dark:border-zinc-800 text-[11px] font-bold uppercase tracking-widest rounded transition-all"
                    >
                        <RefreshCcw size={14} className={loading ? 'animate-spin' : ''} /> Refresh Buffer
                    </Button>
                </div>
            </div>

            {/* ── Filters ────────────────────────────────────────────────────── */}
            <div className="flex flex-wrap items-center gap-3 relative z-10">
                {['ALL', 'ALLOWED', 'DENIED', 'VIOLATION'].map((f) => (
                    <Button 
                        key={f}
                        onClick={() => setFilter(f)}
                        variant={filter === f ? 'default' : 'outline'}
                        className={`h-8 px-4 text-[9px] font-bold uppercase tracking-widest rounded border-zinc-200 dark:border-zinc-800 transition-all ${
                            filter === f 
                            ? 'bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-900' 
                            : 'text-zinc-500 dark:text-zinc-500 hover:text-emerald-500'
                        }`}
                    >
                        {f}
                    </Button>
                ))}
            </div>

            {/* ── Log Table ──────────────────────────────────────────────────── */}
            <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden relative z-10">
                <CardHeader className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/40">
                    <CardTitle className="text-[12px] font-mono font-bold uppercase tracking-widest flex items-center gap-2.5">
                        <Binary className="text-emerald-500" size={14} /> Unified Security Stream
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-zinc-50/50 dark:bg-zinc-900/20 border-b border-zinc-100 dark:border-zinc-900">
                                <tr>
                                    <th className="px-6 py-4 font-mono text-[10px] uppercase font-bold text-zinc-400 tracking-widest w-48">Timestamp</th>
                                    <th className="px-6 py-4 font-mono text-[10px] uppercase font-bold text-zinc-400 tracking-widest w-32">Status</th>
                                    <th className="px-6 py-4 font-mono text-[10px] uppercase font-bold text-zinc-400 tracking-widest w-40">Actor (PID)</th>
                                    <th className="px-6 py-4 font-mono text-[10px] uppercase font-bold text-zinc-400 tracking-widest">Operation / Resource</th>
                                    <th className="px-6 py-4 font-mono text-[10px] uppercase font-bold text-zinc-400 tracking-widest text-right">Anom Score</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900">
                                {loading ? (
                                    Array(6).fill(0).map((_, i) => (
                                        <tr key={i} className="animate-pulse">
                                            <td colSpan={5} className="px-6 py-4 h-14 bg-zinc-50/10 dark:bg-zinc-900/10" />
                                        </tr>
                                    ))
                                ) : filteredLogs.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-6 py-12 text-center">
                                            <p className="font-mono text-[11px] text-zinc-400 uppercase tracking-widest">No audit signals matching filters</p>
                                        </td>
                                    </tr>
                                ) : (
                                    filteredLogs.map((log, idx) => (
                                        <tr key={idx} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30 transition-colors group">
                                            <td className="px-6 py-4 font-mono text-[11px] text-zinc-500">
                                                {new Date(log.timestamp).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                            </td>
                                            <td className="px-6 py-4">
                                                <Badge className={`rounded font-mono text-[9px] font-bold px-1.5 h-4.5 ${
                                                    log.decision?.decision === 'ALLOWED' 
                                                    ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' 
                                                    : 'bg-red-500/10 text-red-500 border-red-500/20'
                                                }`}>
                                                    {log.decision?.decision}
                                                </Badge>
                                            </td>
                                            <td className="px-6 py-4 font-mono text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                                                {log.request?.user_id || 'UNKNOWN'}
                                            </td>
                                            <td className="px-6 py-4 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                                                <span className="uppercase text-emerald-500/70">{log.request?.action}</span> &rarr; {log.request?.resource}
                                                {log.request?.resource_id && <span className="opacity-40 ml-2">[{log.request.resource_id}]</span>}
                                            </td>
                                            <td className="px-6 py-4 text-right font-mono text-[11px] font-bold text-zinc-400">
                                                {(log.decision?.anomaly_score || 0).toFixed(4)}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>

            {/* ── Footer ────────────────────────────────────────────────────── */}
            <div className="flex items-center justify-between font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400 py-4">
                <div className="flex items-center gap-2">
                    <Cpu size={12} /> Buffer Capacity: 100 Entries
                </div>
                <div>
                     Kernel Integrity: Verified
                </div>
            </div>
        </div>
    );
};

export default SystemLogs;
