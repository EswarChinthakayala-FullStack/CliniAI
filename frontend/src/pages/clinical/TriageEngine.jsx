import React, { useState, useEffect } from 'react';
import Logo from '../../components/Logo';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { 
    Zap, 
    ChevronRight, 
    Bot, 
    BrainCircuit, 
    Activity, 
    CheckCircle2, 
    MoreHorizontal, 
    Search,
    Clock,
    User,
    ShieldCheck,
    Mic,
    MoreVertical
} from 'lucide-react';
import { 
    ResponsiveContainer, 
    LineChart, 
    Line, 
    XAxis, 
    YAxis, 
    CartesianGrid, 
    Tooltip 
} from 'recharts';

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) — no rounded-md / rounded-lg / rounded-xl anywhere.
   ───────────────────────────────────────────────────────────────────────────── */

const MOCK_TRIAGE = [
    { id: 'T-101', patient: 'James Wilson', urgency: 'emergency', score: 0.94, time: '2m ago', active: true },
    { id: 'T-102', patient: 'Sarah Miller', urgency: 'urgent', score: 0.72, time: '15m ago', active: true },
    { id: 'T-103', patient: 'Robert Chen', urgency: 'routine', score: 0.35, time: '1h ago', active: false },
    { id: 'T-104', patient: 'Emily Davis', urgency: 'emergency', score: 0.88, time: '4m ago', active: true },
];

const MOCK_LINE = [
    { time: '08:00', load: 12 },
    { time: '10:00', load: 45 },
    { time: '12:00', load: 32 },
    { time: '14:00', load: 67 },
    { time: '16:00', load: 40 },
    { time: '18:00', load: 22 },
];

const tickStyle = { fontSize: 10, fontWeight: 600, fontFamily: 'ui-monospace, monospace', fill: '#71717a' };

const TriageEngine = () => {
    const [loading, setLoading] = useState(true);
    const [triageFeeds, setTriageFeeds] = useState([]);
    const [loadProfile, setLoadProfile] = useState(MOCK_LINE);
    const [stats, setStats] = useState({ total_24h: 0, active_now: 0, accuracy: 98.4, avg_process_time: '1.2s' });
    const [simulating, setSimulating] = useState(false);
    const [recommendation, setRecommendation] = useState("Initializing Agent optimization analysis...");

    const fetchTriageFeed = async () => {
        try {
            const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";
            const req = await fetch(`${apiUrl}/api/clinical/triage/feed`);
            const res = await req.json();
            if (res.feed) {
                setTriageFeeds(res.feed);
            }
            if (res.stats) {
                setStats(res.stats);
            }
            if (res.load) {
                setLoadProfile(res.load);
            }
            if (res.recommendation) {
                setRecommendation(res.recommendation);
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchTriageFeed();
        const intervalId = setInterval(fetchTriageFeed, 10000); 
        return () => clearInterval(intervalId);
    }, []);

    const triggerTestTriage = async () => {
        setSimulating(true);
        try {
            const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";
            await fetch(`${apiUrl}/api/clinical/triage/test`, { method: "POST" });
            setTimeout(fetchTriageFeed, 1000); // Give it a second to process
        } catch (err) {
            console.error("Test failed:", err);
        } finally {
            setTimeout(() => setSimulating(false), 2000);
        }
    };

    if (loading) {
        return (
            <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-zinc-400 dark:text-zinc-600">
                <Logo className="animate-spin" variant="icon" />
                <span className="font-mono text-[11px] uppercase tracking-[0.15em]">Calibrating Triage Matrices…</span>
            </div>
        );
    }

    const urgencyColor = (u) => {
        if (u === 'emergency') return 'bg-red-500/10 text-red-500 border-red-500/20';
        if (u === 'urgent')    return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
        return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
    };

    return (
        <div className="max-w-7xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500">
            <div className="gw-grid-bg" />
            <div className="gw-glow" />

            {/* ── Page Header ─────────────────────────────────────────────── */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-7 border-b border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-3.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500 shadow-sm shadow-emerald-500/10">
                        <Zap size={18} />
                    </div>
                    <div>
                        <h1 className="text-[19px] font-bold tracking-tight leading-none mb-1 text-zinc-900 dark:text-zinc-50 font-sans">
                            Agent 01: Symptom Triage
                        </h1>
                        <p className="text-[13px] text-zinc-500 dark:text-zinc-400 font-medium italic">
                            Real-time Clinical Prioritisation &amp; Dispatch Routing
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Button 
                        disabled={simulating}
                        onClick={triggerTestTriage}
                        variant="outline" 
                        size="sm" 
                        className={`h-9 rounded gap-2 transition-all ${simulating ? 'opacity-50 border-zinc-500' : 'border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20'} text-[11px] font-bold`}>
                        <Activity size={13} className={simulating ? "animate-pulse" : ""} /> 
                        {simulating ? "Dispatching..." : "Simulate Triage Event"}
                    </Button>
                    <Button variant="outline" size="sm" className="h-9 rounded gap-2 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-transparent text-[11px] font-bold">
                        <BrainCircuit size={13} /> Model v3.1
                    </Button>
                    <Button className="h-9 rounded gap-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-[11px] shadow-sm transition-colors cursor-default">
                        <CheckCircle2 size={14} /> System Health: OK
                    </Button>
                </div>
            </div>

            {/* ── Stats Dashboard ─────────────────────────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {[
                    { label: 'Total Triage events', val: stats.total_24h, desc: 'Last 24 hours', icon: <Activity size={15} /> },
                    { label: 'Avg Triage time', val: stats.avg_process_time, desc: 'Latency index', icon: <Clock size={15} /> },
                    { label: 'Triage Accuracy', val: `${stats.accuracy}%`, desc: 'SHAP Verified', icon: <ShieldCheck size={15} /> },
                    { label: 'Active Sessions', val: stats.active_now, desc: 'Managed by Agent 01', icon: <Bot size={15} /> },
                ].map((s, i) => (
                    <Card key={i} className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 space-y-2 relative overflow-hidden group hover:border-emerald-500/30 transition-colors">
                        <div className="flex items-center justify-between text-zinc-400 group-hover:text-emerald-500 transition-colors">
                            <span className="font-mono text-[9px] font-bold uppercase tracking-widest leading-none">{s.label}</span>
                            {s.icon}
                        </div>
                        <p className="text-[22px] font-bold text-zinc-900 dark:text-zinc-50 leading-none">{s.val}</p>
                        <p className="text-[11px] text-zinc-500 font-medium">{s.desc}</p>
                    </Card>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* ── Active Triage Feed ─────────────────────────────────── */}
                <Card className="lg:col-span-2 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden flex flex-col min-h-[500px]">
                    <CardHeader className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-900 flex flex-row items-center justify-between bg-zinc-50/50 dark:bg-zinc-900/60">
                        <CardTitle className="text-[13px] font-bold uppercase tracking-widest text-zinc-400">Live Decision Feed</CardTitle>
                        <div className="relative w-48">
                            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                            <Input placeholder="Search UID..." className="h-7 pl-8 text-[10px] rounded border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900" />
                        </div>
                    </CardHeader>
                    <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-900">
                        {triageFeeds.length === 0 ? (
                            <div className="p-10 text-center text-zinc-500 font-mono text-[11px] uppercase tracking-widest">
                                Processing real-time feeds...
                            </div>
                        ) : (
                            triageFeeds.map((item) => (
                                <div key={item.id} className="p-5 flex items-center gap-6 hover:bg-zinc-50/50 dark:hover:bg-zinc-900/40 cursor-pointer group transition-all">
                                    <div className={`w-1.5 h-10 rounded-full shrink-0 transition-opacity ${item.active ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-800'}`} />
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-3 mb-1.5">
                                            <p className="text-[14px] font-bold text-zinc-900 dark:text-zinc-50 truncate leading-none">
                                                {item.patient}
                                            </p>
                                            <Badge className={`rounded font-mono text-[9px] font-bold border px-1.5 h-4 pointer-events-none uppercase tracking-wide ${urgencyColor(item.urgency)}`}>
                                                {item.urgency}
                                            </Badge>
                                        </div>
                                        <div className="flex items-center gap-3 font-mono text-[10px] text-zinc-400 uppercase tracking-tighter">
                                            <span>FID: {item.id}</span>
                                            <span className="text-zinc-200 dark:text-zinc-800">|</span>
                                            <span>Decision Score: {item.score}</span>
                                            <span className="text-zinc-200 dark:text-zinc-800">|</span>
                                            <span className="flex items-center gap-1"><Clock size={10} /> {item.time}</span>
                                        </div>
                                        {item.symptoms && (
                                            <p className="text-[11px] text-zinc-500 mt-2 truncate w-full italic">
                                                "{item.symptoms}"
                                            </p>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button 
                                            onClick={() => window.location.href=`/clinical/decision/${item.patient_id}`}
                                            variant="ghost" size="sm" className="h-8 rounded text-[11px] font-bold text-emerald-500 hover:bg-emerald-500/10">View Decision <ChevronRight size={13} /></Button>
                                        <Button variant="ghost" size="icon" className="h-8 w-8 rounded text-zinc-300 dark:text-zinc-700 hover:text-zinc-900"><MoreVertical size={14} /></Button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </Card>

                {/* ── Load Balancing & Insights ─────────────────────────── */}
                <div className="space-y-6 flex flex-col">
                    <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden">
                        <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-900">
                            <CardTitle className="font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-400 dark:text-zinc-500 flex items-center gap-2">
                                <Activity size={13} /> Load Profile
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="px-2 pt-6 pb-2">
                             <ResponsiveContainer width="100%" height={180}>
                                <LineChart data={loadProfile} margin={{ top: 0, right: 10, left: -20, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" opacity={0.3} />
                                    <XAxis dataKey="time" axisLine={false} tickLine={false} tick={tickStyle} />
                                    <YAxis axisLine={false} tickLine={false} tick={tickStyle} />
                                    <Tooltip 
                                        contentStyle={{ backgroundColor: 'black', border: 'none', borderRadius: '4px', fontSize: '10px' }} 
                                        itemStyle={{ color: 'white' }}
                                    />
                                    <Line type="monotone" dataKey="load" stroke="#10B981" strokeWidth={2} dot={{ fill: '#10B981', r: 3 }} />
                                </LineChart>
                             </ResponsiveContainer>
                        </CardContent>
                    </Card>

                    <Card className="rounded border border-emerald-500/20 bg-emerald-500/[0.03] shadow-none flex-1">
                        <CardHeader className="px-5 py-4 border-b border-emerald-500/10">
                            <CardTitle className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-emerald-600 dark:text-emerald-400">Agent Optimization</CardTitle>
                        </CardHeader>
                        <CardContent className="p-5 space-y-4 font-mono text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed italic">
                            <p>"{recommendation}"</p>
                            <Button className="w-full h-9 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-[11px] shadow-sm uppercase tracking-widest mt-4">Execute Re-routing</Button>
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* ── Triage Footer ── */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-zinc-100 dark:border-zinc-900">
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-zinc-300 dark:text-zinc-700 underline underline-offset-4 decoration-emerald-500/20">
                    Agent Peer-Review Protocol: Passive Monitoring Active
                </div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-zinc-300 dark:text-zinc-700">
                    MediAgents Collective &middot; Cluster 002-Alpha
                </div>
            </div>
        </div>
    );
};

export default TriageEngine;
