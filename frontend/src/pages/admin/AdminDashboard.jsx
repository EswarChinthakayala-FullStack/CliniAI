import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import Logo from '../../components/Logo';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import {
    Activity,
    Users,
    ShieldCheck,
    Zap,
    Server,
    AlertCircle,
    TrendingUp,
    Clock,
    Database,
    Binary,
    BrainCircuit,
    Cpu,
    ArrowUpRight,
    Search,
    LayoutDashboard,
    Globe,
    Terminal
} from 'lucide-react';
import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    BarChart,
    Bar
} from 'recharts';

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) — no rounded-md / rounded-lg / rounded-xl anywhere.
   ───────────────────────────────────────────────────────────────────────────── */

const AdminDashboard = () => {
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchHealth = async () => {
            try {
                const response = await fetch(`${import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'}/api/admin/health`);
                if (!response.ok) throw new Error("Failed to fetch cluster health");
                const data = await response.json();
                setStats(data);
                setLoading(false);
            } catch (error) {
                console.error("Health Sync Error:", error);
            }
        };

        fetchHealth();
        const interval = setInterval(fetchHealth, 15000); // 15s refresh
        return () => clearInterval(interval);
    }, []);


    if (loading) return (
        <div className="h-[70vh] flex flex-col items-center justify-center gap-6 animate-in fade-in duration-500 text-muted-foreground">
            <Logo className="animate-spin" variant="icon" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] animate-pulse">
                Syncing Kernel Cluster Alpha...
            </span>
        </div>
    );

    return (
        <div className="max-w-7xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500 overflow-hidden relative">
            <div className="gw-grid-bg" />
            <div className="gw-glow" />

            {/* ── Page Header ─────────────────────────────────────────────── */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-7 border-b border-zinc-200 dark:border-zinc-800 relative z-[100]">
                <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded border border-emerald-500/20 bg-emerald-500/10 flex items-center justify-center text-emerald-500 shadow-xl shadow-emerald-500/10">
                        <Binary size={24} />
                    </div>
                    <div>
                        <h1 className="text-[22px] font-bold tracking-tight leading-none mb-1.5 text-zinc-900 dark:text-zinc-50 uppercase">
                            Ops Command Center
                        </h1>
                        <p className="font-mono text-[10px] font-bold tracking-[0.1em] text-zinc-400 dark:text-zinc-500 uppercase flex items-center gap-2">
                             <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> Platform Authority &middot; Cluster Alpha
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Link to="/admin/audit">
                        <Button variant="outline" className="h-10 gap-2 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-transparent text-[11px] font-bold uppercase tracking-wider rounded group hover:border-emerald-500/50">
                            <Server size={14} className="group-hover:text-emerald-500" /> System Logs
                        </Button>
                    </Link>
                </div>
            </div>

            {/* ── Metric Cards ────────────────────────────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 relative z-10">
                {[
                    { label: 'Network Load', val: stats?.stats?.network_load || '0%', trend: stats?.stats?.trends?.load || '0%', icon: <Cpu size={14} /> },
                    { label: 'Active Sessions', val: stats?.stats?.active_sessions || 0, trend: stats?.stats?.trends?.sessions || '0%', icon: <Users size={14} /> },
                    { label: 'Security Score', val: stats?.stats?.security_score || '99.8', trend: 'Optimal', icon: <ShieldCheck size={14} /> },
                    { label: 'API Latency', val: stats?.stats?.api_latency || '45ms', trend: stats?.stats?.trends?.latency || '0ms', icon: <Zap size={14} /> },
                ].map((stat, i) => (
                    <Card key={i} className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden hover:border-emerald-500/30 transition-colors group">
                        <div className="p-5 space-y-3">
                            <div className="flex items-center justify-between text-zinc-400 group-hover:text-emerald-500 transition-colors">
                                <span className="font-mono text-[9px] font-bold uppercase tracking-widest">{stat.label}</span>
                                {stat.icon}
                            </div>
                            <div className="text-[28px] font-bold text-zinc-900 dark:text-zinc-50 tracking-tighter leading-none">{stat.val}</div>
                            <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-emerald-500 underline decoration-emerald-500/20 underline-offset-4">{stat.trend}</div>
                        </div>
                    </Card>
                ))}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 relative z-10">
                
                {/* ── Orchestration Fleet ─────────────────────────────────── */}
                <Card className="xl:col-span-2 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden min-h-[500px] flex flex-col">
                    <CardHeader className="px-6 py-5 border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/40">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <CardTitle className="text-[14px] font-bold uppercase tracking-widest flex items-center gap-2.5">
                                <BrainCircuit className="text-emerald-500" size={16} />
                                MediAgent Orchestration Fleet
                            </CardTitle>
                            <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 rounded font-mono text-[9px] font-bold uppercase px-2 h-5">
                                {stats?.fleet?.status_text || 'Detecting Fleet...'}
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="p-6 overflow-y-auto flex-1">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {stats?.fleet?.agents?.map((agent) => (
                                <div key={agent.id} className="p-4 rounded border border-zinc-100 dark:border-zinc-800 bg-zinc-50/30 dark:bg-zinc-900/40 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-all group cursor-pointer relative">
                                    <div className="absolute top-2 right-2">
                                        <div className={`h-1.5 w-1.5 rounded-full ${agent.status === 'online' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                                    </div>
                                    <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-600 mb-1.5">Node {agent.id}</p>
                                    <h4 className="text-[13px] font-bold text-zinc-900 dark:text-zinc-50 truncate">{agent.name}</h4>
                                    <div className="mt-4 flex items-center justify-between">
                                        <span className="font-mono text-[10px] text-zinc-400 font-bold italic">{agent.latency}</span>
                                        <ArrowUpRight size={14} className="text-zinc-300 dark:text-zinc-700 group-hover:text-emerald-500 transition-all opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                    <div className="px-6 py-4 border-t border-zinc-100 dark:border-zinc-900 bg-zinc-50/30 dark:bg-zinc-950/40">
                         <Link to="/admin/agents">
                            <Button 
                                variant="ghost" 
                                className="w-full text-[11px] font-bold uppercase tracking-widest text-zinc-400 hover:text-emerald-500 h-9"
                            >
                                View Fleet Matrix Overview
                            </Button>
                         </Link>
                    </div>
                </Card>

                {/* ── Analytics & Health ─────────────────────────────────── */}
                <div className="space-y-6 flex flex-col">
                    <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden">
                        <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-900 flex flex-row items-center justify-between">
                            <CardTitle className="font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-400 dark:text-zinc-500 flex items-center gap-2">
                                <Activity className="text-emerald-500" size={13} /> Throughput Pulse
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="px-2 pt-6 pb-2">
                            <div className="h-44 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={stats?.stats?.throughput_pulse || []}>
                                        <defs>
                                            <linearGradient id="colorV" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#10B981" stopOpacity={0.15} />
                                                <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" opacity={0.3} />
                                        <XAxis dataKey="t" hide />
                                        <Area type="monotone" dataKey="v" stroke="#10B981" fillOpacity={1} fill="url(#colorV)" strokeWidth={2.5} dot={{ fill: '#10B981', r: 3 }} />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                            <div className="px-4 py-2 flex justify-between items-center font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-400">
                                <span>{stats?.stats?.throughput_pulse?.[0]?.t || '00:00'}</span>
                                <span className="text-emerald-500 uppercase tracking-widest italic font-black">Live Pulse Stream Active</span>
                                <span>{stats?.stats?.throughput_pulse?.[stats?.stats?.throughput_pulse?.length - 1]?.t || '23:59'}</span>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden relative group">
                        <div className="absolute top-0 right-0 p-4 opacity-10 rotate-12 group-hover:rotate-0 transition-transform duration-500">
                            <Database size={48} className="text-emerald-500" />
                        </div>
                        <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-900">
                             <CardTitle className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400">Memory & Storage Utilization</CardTitle>
                        </CardHeader>
                        <CardContent className="p-6 space-y-5">
                            <div className="space-y-2">
                                <div className="flex items-center justify-between text-[13px] font-bold">
                                    <span className="text-zinc-500 dark:text-zinc-400">{stats?.storage?.label || 'Primary Partition'}</span>
                                    <span className="text-zinc-900 dark:text-zinc-50">{stats?.storage?.used} / {stats?.storage?.total}</span>
                                </div>
                                <div className="h-1.5 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden shadow-inner">
                                    <div className="h-full bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.4)] transition-all duration-1000" style={{ width: stats?.storage?.percent || '0%' }} />
                                </div>
                            </div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium italic leading-relaxed">
                                {stats?.storage?.available} available. Federated storage expansion scheduled on reaching 85% volumetric load.
                            </p>
                            <Button className="w-full h-10 rounded bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-950 font-bold text-[11px] uppercase tracking-widest mt-2 hover:bg-emerald-500 hover:dark:bg-emerald-500 transition-colors">
                                Allocation Manager
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* ── System Footer ── */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-zinc-100 dark:border-zinc-800 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-300 dark:text-zinc-700">
                <div className="flex items-center gap-3">
                    <Globe size={12} />
                    <span>Cluster: Alpha-Region-01</span>
                </div>
                <div className="flex items-center gap-2 text-emerald-500/60 font-black">
                     <ShieldCheck size={12} /> Immutable Audit Chain Active
                </div>
                <span>Kernel v2.14.0 Stable</span>
            </div>
        </div>
    );
};

export default AdminDashboard;
