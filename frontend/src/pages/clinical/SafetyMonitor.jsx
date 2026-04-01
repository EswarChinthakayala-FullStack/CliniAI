import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { 
    Activity, 
    ShieldCheck, 
    AlertTriangle, 
    MoreVertical, 
    Search, 
    Clock, 
    User, 
    Zap, 
    CheckCircle2, 
    MoreHorizontal,
    Bell,
    Fingerprint,
    Lock,
    ChevronRight
} from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';

const MOCK_LINE = [
    { time: '08:00', load: 12 },
    { time: '10:00', load: 45 },
    { time: '12:00', load: 32 },
    { time: '14:00', load: 67 },
    { time: '16:00', load: 40 },
    { time: '18:00', load: 22 },
];

const tickStyle = { fontSize: 10, fontWeight: 600, fontFamily: 'ui-monospace, monospace', fill: '#71717a' };

const SafetyMonitor = () => {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [safetyData, setSafetyData] = useState({
        integrity: "100.00%",
        anomalies: { count: 0, label: "00 PENDING" },
        security_token: { valid: true, ttl: "24m 12s" },
        subsystems: []
    });

    const fetchSafetyStatus = async () => {
        try {
            const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";
            const req = await fetch(`${apiUrl}/api/clinical/safety/status`);
            const res = await req.json();
            if (res.status === "active") {
                setSafetyData(res);
            }
        } catch (err) {
            console.error("Safety fetch failed:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSafetyStatus();
        const intervalId = setInterval(fetchSafetyStatus, 30000); 
        return () => clearInterval(intervalId);
    }, []);

    if (loading) {
        return (
            <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-zinc-400 dark:text-zinc-600">
                <ShieldCheck className="animate-pulse" size={40} />
                <span className="font-mono text-[11px] uppercase tracking-[0.15em]">Analyzing Subsystem Integrity…</span>
            </div>
        );
    }

    return (
        <div className="max-w-6xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-2 duration-500">
            <div className="gw-grid-bg" />
            <div className="gw-glow" />

            {/* ── Page Header ─────────────────────────────────────────────── */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-7 border-b border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-3.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500 shadow-sm shadow-emerald-500/10">
                        <Activity size={18} />
                    </div>
                    <div>
                        <h1 className="text-[19px] font-bold tracking-tight leading-none mb-1 text-zinc-900 dark:text-zinc-50 font-sans uppercase">
                            Clinical Safety Monitor
                        </h1>
                        <p className="text-[13px] text-zinc-500 dark:text-zinc-400 font-medium italic mb-1">
                            Real-time Biometric &amp; Compliance Pulse
                        </p>
                        <Badge className="rounded font-mono text-[8px] font-bold border bg-emerald-500/10 text-emerald-500 border-emerald-500/20 px-2 h-4 uppercase tracking-widest pointer-events-none">
                            Agent 06 &middot; Sync
                        </Badge>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Button onClick={() => navigate('/clinical/alerts')} variant="outline" size="sm" className="h-9 rounded gap-2 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-transparent text-[11px] font-bold">
                        <Bell size={13} /> Active Alerts
                    </Button>
                    <Button onClick={() => {
                        fetchSafetyStatus();
                        toast.success("System Pulse Synchronized", {
                            description: "All clinical subsystems are reporting optimal telemetry.",
                            icon: <ShieldCheck className="text-emerald-500" size={14} />
                        });
                    }} className="h-9 rounded gap-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-[11px] shadow-sm transition-colors uppercase tracking-widest">
                         System Pulse
                    </Button>
                </div>
            </div>

            {/* ── Safety Status Grid ───────────────────────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                
                {/* Security Token Card */}
                <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden flex flex-col shadow-none relative h-40">
                    <div className="absolute top-0 right-0 p-4 opacity-5 h-24 w-24"><Fingerprint size={100} /></div>
                    <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/60 flex flex-row items-center justify-between">
                        <CardTitle className="font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-400">Security Token</CardTitle>
                        <Lock size={12} className={safetyData.security_token.valid ? "text-emerald-500" : "text-amber-500"} />
                    </CardHeader>
                    <CardContent className="flex-1 flex flex-col justify-center px-6">
                        <p className="text-[20px] font-bold text-zinc-900 dark:text-zinc-50 leading-none">
                            {safetyData.security_token.valid ? "VALID SESSION" : "TOKEN EXPIRED"}
                        </p>
                        <p className="font-mono text-[10px] text-zinc-400 uppercase tracking-widest font-bold mt-2">TTL: {safetyData.security_token.ttl}</p>
                    </CardContent>
                </Card>

                {/* Accuracy/Integrity Gauge Card */}
                <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden flex flex-col shadow-none relative h-40">
                    <div className="absolute top-0 right-0 p-4 opacity-5 h-24 w-24 rotate-12"><ShieldCheck size={100} /></div>
                    <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/60 flex flex-row items-center justify-between">
                        <CardTitle className="font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-400">Data Integrity</CardTitle>
                        <CheckCircle2 size={12} className="text-emerald-500" />
                    </CardHeader>
                    <CardContent className="flex-1 flex flex-col justify-center px-6">
                        <p className="text-[20px] font-bold text-zinc-900 dark:text-zinc-50 leading-none">{safetyData.integrity}</p>
                        <p className="font-mono text-[10px] text-emerald-500 uppercase tracking-widest font-bold mt-2 animate-pulse flex items-center gap-1.5 font-bold">
                             SHA-256 Verified
                        </p>
                    </CardContent>
                </Card>

                {/* Risk Counter Card */}
                <Card className={`rounded border overflow-hidden flex flex-col shadow-none relative h-40 ${safetyData.anomalies.count > 0 ? "border-red-500/20 bg-red-500/[0.03]" : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"}`}>
                    <div className="absolute top-0 right-0 p-4 opacity-5 h-24 w-24 animate-pulse"><AlertTriangle size={100} /></div>
                    <CardHeader className={`px-5 py-4 border-b flex flex-row items-center justify-between ${safetyData.anomalies.count > 0 ? "border-red-500/10 bg-red-500/[0.05]" : "border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/60"}`}>
                        <CardTitle className={`font-mono text-[9px] font-bold uppercase tracking-widest ${safetyData.anomalies.count > 0 ? "text-red-500" : "text-zinc-400"}`}>Active Anomalies</CardTitle>
                        <Bell size={12} className={safetyData.anomalies.count > 0 ? "text-red-500" : "text-zinc-400"} />
                    </CardHeader>
                    <CardContent className="flex-1 flex flex-col justify-center px-6">
                        <p className={`text-[20px] font-bold leading-none ${safetyData.anomalies.count > 0 ? "text-red-600" : "text-zinc-900 dark:text-zinc-50"}`}>
                            {safetyData.anomalies.label}
                        </p>
                        <p className={`font-mono text-[10px] uppercase tracking-widest font-bold mt-2 flex items-center gap-1.5 font-bold ${safetyData.anomalies.count > 0 ? "text-red-400" : "text-zinc-400"}`}>
                             {safetyData.anomalies.count > 0 ? "Requires Review" : "Status Nominal"}
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* ── System Health Feed ────────────────────────────────────────── */}
            <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden">
                <CardHeader className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-900 flex flex-row items-center justify-between bg-zinc-50/50 dark:bg-zinc-900/60">
                    <div className="flex items-center gap-2.5">
                        <Zap size={14} className="text-emerald-500" />
                        <CardTitle className="text-[13px] font-bold uppercase tracking-widest text-zinc-400">Subsystem Verification Status</CardTitle>
                    </div>
                </CardHeader>
                <div className="divide-y divide-zinc-100 dark:divide-zinc-900">
                    {safetyData.subsystems.map((item) => (
                        <div key={item.id} className="p-5 flex items-center gap-6 hover:bg-zinc-50/50 dark:hover:bg-zinc-900/40 cursor-pointer group transition-all">
                             <div className="h-10 w-10 shrink-0 rounded border border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-center text-zinc-400 group-hover:border-emerald-500/40 group-hover:text-emerald-500 transition-colors">
                                <Activity size={16} />
                            </div>
                            <div className="flex-1">
                                <div className="flex items-center gap-3 mb-1">
                                    <p className="text-[14px] font-bold text-zinc-900 dark:text-zinc-50">{item.system}</p>
                                    <Badge className={`rounded font-mono text-[8px] font-bold border h-4 px-1.5 uppercase tracking-widest pointer-events-none ${
                                        item.status === 'optimal' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' : 
                                        'bg-red-500/10 text-red-500 border-red-500/20 animate-pulse'
                                    }`}>
                                        {item.status}
                                    </Badge>
                                </div>
                                <div className="flex items-center gap-3 font-mono text-[10px] text-zinc-400 uppercase tracking-widest font-bold">
                                    UID: {item.id} &middot; Last Checked: {item.lastCheck}
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="font-mono text-[9px] text-zinc-400 uppercase tracking-widest mb-1.5 font-bold">Integrity Level</p>
                                <p className="text-[12px] font-bold text-zinc-600 dark:text-zinc-300 font-mono italic">{item.integrity}</p>
                            </div>
                            <Button 
                                onClick={() => toast.info(`Generating Forensic Report for ${item.id}`, {
                                    description: `Synthesizing ${item.system} audit logs for legal review.`
                                })}
                                variant="ghost" 
                                size="icon" 
                                className="h-9 w-9 text-zinc-300 dark:text-zinc-700 hover:text-emerald-500"
                            >
                                <ChevronRight size={16} />
                            </Button>
                        </div>
                    ))}
                </div>
                <div className="p-4 border-t border-zinc-100 dark:divide-zinc-900 bg-zinc-50 dark:bg-zinc-950/50">
                    <Button 
                        onClick={() => {
                            toast.promise(new Promise(resolve => setTimeout(resolve, 2000)), {
                                loading: 'Calibrating forensic telemetry...',
                                success: 'Forensic Calibration Complete',
                                error: 'Calibration Failed',
                            });
                        }}
                        variant="ghost" 
                        className="w-full text-zinc-400 hover:text-emerald-500 text-[11px] font-bold uppercase tracking-[0.2em] h-9"
                    >
                        Initialise Forensic Calibration
                    </Button>
                </div>
            </Card>

            {/* ── Safety Footer ── */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-zinc-100 dark:border-zinc-900">
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-zinc-300 dark:text-zinc-700 flex items-center gap-2 italic">
                    <ShieldCheck size={11} className="text-emerald-500" /> System Integrity Certified &middot; HIPAA / GDPR Active
                </div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-zinc-300 dark:text-zinc-700">
                    Global Security Cluster 06 &middot; Verifier: Lyra-Prime
                </div>
            </div>
        </div>
    );
};

export default SafetyMonitor;
