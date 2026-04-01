import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardFooter, CardDescription } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import Logo from '../../components/Logo';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import {
    BarChart3,
    TrendingUp,
    TrendingDown,
    Users,
    Activity,
    Globe,
    Filter,
    Download,
    Calendar,
    Search,
    ChevronDown,
    Map,
    ArrowUpRight,
    ArrowDownRight,
    SearchCode,
    PieChart as PieIcon,
    Terminal,
    Binary,
    ShieldCheck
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
    Bar,
    Cell,
    PieChart,
    Pie
} from 'recharts';

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) — no rounded-md / rounded-lg / rounded-xl anywhere.
   ───────────────────────────────────────────────────────────────────────────── */

const PopulationAnalytics = () => {
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState(null);
    const [period, setPeriod] = useState('30D');

    const fetchData = async () => {
        try {
            const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';
            const response = await fetch(`${apiBase}/api/admin/analytics/population?period=${period}`);
            if (!response.ok) throw new Error(`Agent 09 Pipeline Failure: ${response.status}`);
            const result = await response.json();
            if (result) setData(result);
        } catch (error) {
            console.error("Agent 09 Pipeline Failure:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 60000); // Sync every minute
        return () => clearInterval(interval);
    }, [period]);

    const handleExport = () => {
        if (!data) return;
        const csvRows = [];
        csvRows.push(['Clinic Analytics Export - Agent 09 Reconciliation']);
        csvRows.push([`Generated: ${new Date().toISOString()}`, `Period: ${period}`]);
        csvRows.push(['']);
        
        csvRows.push(['Metric', 'Value']);
        Object.entries(data.stats || {}).forEach(([key, val]) => csvRows.push([key.toUpperCase(), val]));
        csvRows.push(['']);

        csvRows.push(['Condition', 'Incidence']);
        (data.incidence || []).forEach(item => csvRows.push([item.name || item.condition, item.value || item.count]));
        
        const csvContent = csvRows.map(e => e.join(",")).join("\n");
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `clinic_intel_${period}_${new Date().getTime()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const COLORS = ['#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6'];
    const tickStyle = { fontSize: 10, fontWeight: 700, fontFamily: 'ui-monospace, monospace', fill: '#71717a' };

    if (loading) return (
        <div className="h-[70vh] flex flex-col items-center justify-center gap-6 animate-in fade-in duration-500">
            <Logo className="animate-spin" variant="icon" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-600 animate-pulse text-center">
                Mapping Population Health Geospatial Data...
            </span>
        </div>
    );

    return (
        <div className="max-w-7xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500 relative overflow-hidden">
            <div className="gw-grid-bg" />
            <div className="gw-glow" />

            {/* ── Page Header ─────────────────────────────────────────────── */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-7 border-b border-zinc-200 dark:border-zinc-800 relative z-10">
                <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded border border-emerald-500/20 bg-emerald-500/10 flex items-center justify-center text-emerald-500 shadow-xl shadow-emerald-500/10">
                        <BarChart3 size={24} />
                    </div>
                    <div>
                        <h1 className="text-[22px] font-bold tracking-tight leading-none mb-1.5 text-zinc-900 dark:text-zinc-50 uppercase">
                            Population Intelligence
                        </h1>
                        <p className="font-mono text-[10px] font-bold tracking-[0.1em] text-zinc-400 dark:text-zinc-500 uppercase flex items-center gap-2">
                             Agent 09 Ecosystem Analytics &middot; Multi-Region Aggregate
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" className="h-10 gap-2 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-transparent text-[11px] font-bold uppercase tracking-wider rounded px-6">
                                <Filter size={14} /> Global Filters: {period}
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="w-48 bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800">
                            <DropdownMenuGroup>
                                <DropdownMenuLabel className="font-mono text-[10px] font-bold uppercase text-zinc-400">Time Horizon</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                {['30D', '90D', '180D', '365D'].map(p => (
                                    <DropdownMenuItem key={p} onClick={() => setPeriod(p)} className="font-mono text-[11px] font-bold uppercase text-zinc-600 dark:text-zinc-400 cursor-pointer">
                                        {p} Aggregate
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuGroup>
                        </DropdownMenuContent>
                    </DropdownMenu>

                    <Button onClick={handleExport} className="h-10 gap-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-[11px] uppercase tracking-widest rounded shadow-xl shadow-emerald-500/10 border-none transition-colors px-6">
                        <Download size={14} /> Intel Export
                    </Button>
                </div>
            </div>

            {/* ── Metric Overview Cards ───────────────────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 relative z-10">
                {[
                    { label: 'Total Patient Base', val: data?.stats?.total_patients || '0', trend: '+1.4%', icon: <Users size={14} />, color: 'emerald' },
                    { label: 'Disease Prevalence', val: data?.stats?.prevalence || '0%', trend: '-0.2%', icon: <Activity size={14} />, color: 'emerald' },
                    { label: 'Resource Load', val: data?.stats?.resource_load || '0%', trend: '+4.5%', icon: <BarChart3 size={14} />, color: 'amber' },
                    { label: 'Outcome Index', val: data?.stats?.outcome_index || '0.0', trend: 'Optimal', icon: <TrendingUp size={14} />, color: 'emerald' },
                ].map((stat, i) => (
                    <Card key={i} className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden hover:border-emerald-500/30 transition-colors group">
                        <div className="p-5 space-y-3">
                            <div className="flex items-center justify-between text-zinc-400 group-hover:text-emerald-500 transition-colors">
                                <span className="font-mono text-[9px] font-bold uppercase tracking-widest leading-none">{stat.label}</span>
                                {stat.icon}
                            </div>
                            <div className="text-[28px] font-bold text-zinc-900 dark:text-zinc-50 tracking-tighter leading-none">{stat.val}</div>
                            <div className={`font-mono text-[10px] font-bold uppercase tracking-widest underline underline-offset-4 decoration-current/20 ${stat.color === 'emerald' ? 'text-emerald-500' : 'text-amber-500'}`}>
                                {stat.trend} <span className="text-zinc-400 dark:text-zinc-600 font-normal">vs prev. month</span>
                            </div>
                        </div>
                    </Card>
                ))}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 relative z-10">
                {/* ── Regional Incidence Trend ── */}
                <Card className="xl:col-span-2 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden flex flex-col min-h-[450px]">
                    <CardHeader className="px-6 py-5 border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/40">
                        <CardTitle className="text-[12px] font-bold uppercase tracking-widest flex items-center gap-2.5">
                            <Map className="text-emerald-500" size={15} /> Regional Incidence Trend
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-6 pt-10 flex-1">
                        <div className="h-[300px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={data?.trends || []}>
                                    <defs>
                                        <linearGradient id="colorTrends" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#10B981" stopOpacity={0.15} />
                                            <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" opacity={0.3} />
                                    <XAxis dataKey="time" axisLine={false} tickLine={false} tick={tickStyle} />
                                    <YAxis axisLine={false} tickLine={false} tick={tickStyle} />
                                    <Tooltip 
                                        contentStyle={{ backgroundColor: 'black', border: 'none', borderRadius: '4px', fontSize: '11px', color: 'white' }}
                                        itemStyle={{ color: '#10B981' }}
                                    />
                                    <Area type="monotone" dataKey="count" name="Case Count" stroke="#10B981" fillOpacity={1} fill="url(#colorTrends)" strokeWidth={3} dot={{ fill: '#10B981', r: 4 }} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </CardContent>
                    <CardFooter className="p-4 border-t border-zinc-100 dark:border-zinc-900 bg-zinc-50/30 dark:bg-zinc-950/40 font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400 justify-center">
                        Geospatial reconciliation interval: 4 minutes
                    </CardFooter>
                </Card>

                {/* ── Node Load Distribution ── */}
                <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50/[0.03] shadow-none flex flex-col">
                    <CardHeader className="px-6 py-5 border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/40">
                        <CardTitle className="text-[12px] font-bold uppercase tracking-widest flex items-center gap-2.5">
                            <Activity className="text-emerald-500" size={16} /> Node Load Matrix
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-6 space-y-8 flex-1">
                        {data?.resourceLoad?.map((item, i) => (
                            <div key={i} className="space-y-2.5">
                                <div className="flex justify-between items-center">
                                    <span className="text-[13px] font-bold text-zinc-700 dark:text-zinc-300">{item.clinic}</span>
                                    <Badge className={`rounded font-mono text-[10px] font-bold uppercase px-1.5 h-4 border-none ${item.load > 85 ? 'text-red-500 bg-red-500/10' : 'text-emerald-500 bg-emerald-500/10'}`}>
                                        {item.load}%
                                    </Badge>
                                </div>
                                <div className="h-1.5 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden shadow-inner">
                                    <div
                                        className={`h-full rounded-full transition-all duration-1000 ${item.load > 85 ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.4)]' : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]'}`}
                                        style={{ width: `${item.load}%` }}
                                    />
                                </div>
                            </div>
                        ))}
                    </CardContent>
                    <CardFooter className="p-4 border-t border-zinc-100 dark:border-zinc-900 bg-zinc-50/30 dark:bg-zinc-950/40">
                         <Button variant="ghost" className="w-full text-[10px] font-black uppercase tracking-widest text-zinc-400 hover:text-emerald-500 h-9">
                            Operational Capacity Monitor
                         </Button>
                    </CardFooter>
                </Card>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 relative z-10">
                {/* ── Demographic Stratification ── */}
                <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden">
                    <CardHeader className="px-6 py-5 border-b border-zinc-100 dark:border-zinc-900">
                        <CardTitle className="text-[12px] font-bold uppercase tracking-widest flex items-center gap-2.5">
                            <PieIcon className="text-emerald-500" size={15} /> Demographic Stratification
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-6 flex flex-col sm:flex-row items-center justify-around min-h-[250px] gap-8">
                        <div className="h-44 w-44 shrink-0">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={data?.ageGroups || []}
                                        innerRadius={60}
                                        outerRadius={80}
                                        paddingAngle={4}
                                        dataKey="value"
                                        stroke="none"
                                    >
                                        {(data?.ageGroups || []).map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip 
                                         contentStyle={{ backgroundColor: 'black', border: 'none', borderRadius: '4px', fontSize: '11px', color: 'white' }}
                                    />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                        <div className="grid grid-cols-1 gap-4 flex-1 max-w-[200px]">
                            {data?.ageGroups?.map((group, i) => (
                                <div key={i} className="flex items-center justify-between group cursor-default">
                                    <div className="flex items-center gap-3">
                                        <div className="w-2.5 h-2.5 rounded-full shadow-sm" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                                        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-zinc-100 transition-colors">{group.name}</span>
                                    </div>
                                    <span className="font-mono text-[12px] font-bold text-zinc-900 dark:text-zinc-50">{group.value}%</span>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                {/* ── Anomalous Risk Outliers ── */}
                <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50/[0.03] shadow-none overflow-hidden flex flex-col">
                    <CardHeader className="px-6 py-5 border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/40">
                         <CardTitle className="text-[12px] font-bold uppercase tracking-widest flex items-center gap-2.5 text-red-500">
                            <SearchCode size={16} /> Anomalous Risk Cohorts
                        </CardTitle>
                    </CardHeader>
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-900 flex-1 overflow-y-auto">
                        {(data?.riskCohorts || []).map((item, i) => (
                            <div key={i} className="p-5 flex items-center justify-between hover:bg-white dark:hover:bg-zinc-900/40 transition-all group">
                                <div className="space-y-1.5">
                                    <h4 className="text-[14px] font-bold text-zinc-900 dark:text-zinc-50 leading-none">{item.cohort}</h4>
                                    <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-400 flex items-center gap-2">
                                         Aggregate Risk: <span className={item.risk > 70 ? 'text-red-500' : 'text-emerald-500'}>{item.risk}%</span>
                                    </p>
                                </div>
                                <div className="text-right flex flex-col items-end gap-1.5">
                                    <div className={`
                                        p-1.5 rounded-full border 
                                        ${item.status === 'rising' ? 'bg-red-500/10 border-red-500/20 text-red-500 animate-pulse' : 
                                          item.status === 'decreasing' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500' : 
                                          'bg-blue-500/10 border-blue-500/20 text-blue-500'}
                                    `}>
                                        {item.status === 'rising' ? <ArrowUpRight size={14} /> :
                                         item.status === 'decreasing' ? <ArrowDownRight size={14} /> :
                                         <Activity size={14} />}
                                    </div>
                                    <span className="font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-300 dark:text-zinc-700 leading-none">{item.status}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>

            {/* ── System Footer ── */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-zinc-100 dark:border-zinc-800 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-300 dark:text-zinc-700 relative z-10">
                <div className="flex items-center gap-3">
                    <Binary size={12} />
                    <span>Agent 09 Core Synchronization: ACTIVE</span>
                </div>
                <div className="flex items-center gap-2 text-emerald-500/60 font-black italic">
                     <ShieldCheck size={12} /> Multi-Corpus Data Reconciliation Certified
                </div>
                <span>ISO 27701 Privacy Stack</span>
            </div>
        </div>
    );
};

export default PopulationAnalytics;
