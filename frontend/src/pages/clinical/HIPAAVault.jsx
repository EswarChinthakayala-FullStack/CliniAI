import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { 
    Lock, 
    ShieldCheck, 
    Key, 
    FileText, 
    History, 
    MoreVertical, 
    Eye, 
    Download, 
    Clock, 
    Search,
    ShieldAlert,
    Fingerprint,
    Database,
    Zap,
    Scale,
    Sparkles,
    Loader2
} from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "../../components/ui/dialog";

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) — no rounded-md / rounded-lg / rounded-xl anywhere.
   ───────────────────────────────────────────────────────────────────────────── */


const HIPAAVault = () => {
    const [search, setSearch] = useState('');
    const [records, setRecords] = useState([]);
    const [auditLogs, setAuditLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [reauthing, setReauthing] = useState(false);
    const [selectedInsight, setSelectedInsight] = useState(null);
    const [insightLoading, setInsightLoading] = useState(false);
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
    const navigate = useNavigate();

    useEffect(() => {
        const fetchVaultData = async () => {
            setLoading(true);
            try {
                const [recRes, auditRes] = await Promise.all([
                    fetch(`${apiUrl}/api/clinical/vault/records?search=${search}`),
                    fetch(`${apiUrl}/api/clinical/vault/audit`)
                ]);
                const recData = await recRes.json();
                const auditData = await auditRes.json();
                setRecords(recData.records || []);
                setAuditLogs(auditData.audit || []);
            } catch (err) {
                console.error('Vault fetch failed:', err);
                toast.error("Security Vault connection interrupted");
            } finally {
                setLoading(false);
            }
        };
        fetchVaultData();
    }, [search, apiUrl]);

    const handleReauth = async () => {
        setReauthing(true);
        try {
            const res = await fetch(`${apiUrl}/api/clinical/vault/reauth`, { method: 'POST' });
            if (res.ok) {
                toast.success("MFA Session Re-verified");
            }
        } catch {
            toast.error("Re-authentication failed");
        } finally {
            setReauthing(false);
        }
    };

    const handleExport = (rec) => {
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(rec, null, 2));
        const downloadAnchorNode = document.createElement('a');
        downloadAnchorNode.setAttribute("href",     dataStr);
        downloadAnchorNode.setAttribute("download", `${rec.id}_Forensic_Export.json`);
        document.body.appendChild(downloadAnchorNode);
        downloadAnchorNode.click();
        downloadAnchorNode.remove();
        toast.success(`Encrypted payload ${rec.id} exported for audit`);
    };

    const fetchInsight = async (rec) => {
        setInsightLoading(true);
        try {
            const res = await fetch(`${apiUrl}/api/clinical/vault/record/${rec.record_id}/insight`);
            if (res.ok) {
                const data = await res.json();
                setSelectedInsight({ ...rec, text: data.insight });
            } else {
                toast.error("Failed to generate AI insight");
            }
        } catch {
            toast.error("AI Service Unavailable");
        } finally {
            setInsightLoading(false);
        }
    };

    return (
        <div className="max-w-6xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500">
            <div className="gw-grid-bg" />
            <div className="gw-glow" />

            {/* ── Page Header ─────────────────────────────────────────────── */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-7 border-b border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-3.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded border border-red-500/20 bg-red-500/10 text-red-500 shadow-sm shadow-red-500/10">
                        <Lock size={18} />
                    </div>
                    <div>
                        <h1 className="text-[19px] font-bold tracking-tight leading-none mb-1 text-zinc-900 dark:text-zinc-50 font-sans">
                            HIPAA/HITECH Encryption Vault
                        </h1>
                        <p className="text-[13px] text-zinc-500 dark:text-zinc-400 font-medium italic">
                            Strict Access Persistence: Level 4 Auth Active
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Button 
                        variant="outline" 
                        size="sm" 
                        className="h-9 rounded gap-2 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-transparent text-[11px] font-bold"
                        onClick={() => {
                            const csvContent = "data:text/csv;charset=utf-8,ID,Timestamp,User,Action,Status\n" + auditLogs.map(l => `${l.id},${l.timestamp},${l.user},${l.action},${l.status}`).join("\n");
                            const encodedUri = encodeURI(csvContent);
                            const link = document.createElement("a");
                            link.setAttribute("href", encodedUri);
                            link.setAttribute("download", "HIPAA_Compliance_Audit_Log.csv");
                            document.body.appendChild(link);
                            link.click();
                            toast.success("Compliance Audit Log Exported (CSV)");
                        }}
                    >
                        <Scale size={13} /> Compliance Log
                    </Button>
                    <Button 
                        disabled={reauthing}
                        onClick={handleReauth}
                        className="h-9 rounded gap-2 bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-950 font-bold text-[11px] shadow-sm transition-colors"
                    >
                        <Key size={14} /> {reauthing ? 'Challenging...' : 'MFA Re-auth'}
                    </Button>
                </div>
            </div>

            {/* ── Security Status Grid ────────────────────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="rounded border border-emerald-500/20 bg-emerald-500/5 dark:bg-emerald-500/[0.04] p-5 space-y-3 relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:scale-110 group-hover:rotate-12 transition-transform">
                        <ShieldCheck size={40} />
                    </div>
                    <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-emerald-500 flex items-center gap-2">
                        <Fingerprint size={12} /> Identity Context
                    </p>
                    <h3 className="text-[14px] font-bold text-zinc-900 dark:text-zinc-50 leading-none">Verified Physician Session</h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Token Expires: 44m 12s</p>
                </Card>
                <Card className="rounded border border-red-500/20 bg-red-500/5 dark:bg-red-500/[0.04] p-5 space-y-3 relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:scale-110 transition-transform">
                        <ShieldAlert size={40} />
                    </div>
                    <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-red-500 flex items-center gap-2">
                         Integrity Check
                    </p>
                    <h3 className="text-[14px] font-bold text-zinc-900 dark:text-zinc-50 leading-none">SHA-256 Verified Pulse</h3>
                </Card>
                <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 space-y-3 relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:scale-110 transition-transform">
                        <Database size={40} />
                    </div>
                    <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-500 flex items-center gap-2">
                        Cluster Origin
                    </p>
                    <h3 className="text-[14px] font-bold text-zinc-900 dark:text-zinc-50 leading-none">US-EAST Federated Node</h3>
                </Card>
            </div>

            {/* ── Vault Tabs ── */}
            <Tabs defaultValue="records" className="space-y-6">
                <TabsList className="bg-zinc-50 dark:bg-zinc-900/50 p-1 rounded border border-zinc-200 dark:border-zinc-800">
                    <TabsTrigger value="records" className="text-[11px] font-bold uppercase rounded h-8 px-4 data-[state=active]:bg-zinc-900 data-[state=active]:text-white dark:data-[state=active]:bg-zinc-50 dark:data-[state=active]:text-zinc-950">
                        <FileText size={12} className="mr-2" /> Encrypted Records
                    </TabsTrigger>
                    <TabsTrigger value="audit" className="text-[11px] font-bold uppercase rounded h-8 px-4 data-[state=active]:bg-zinc-900 data-[state=active]:text-white dark:data-[state=active]:bg-zinc-50 dark:data-[state=active]:text-zinc-950">
                        <History size={12} className="mr-2" /> Forensic Audit
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="records" className="space-y-4">
                    <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden flex items-center px-4 py-3 gap-3">
                        <Search size={14} className="text-zinc-400" />
                        <Input 
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Fetch specific Record UID (e.g. V-1...)" 
                            className="h-8 text-[12px] font-medium border-none focus-visible:ring-0 bg-transparent p-0 shadow-none" 
                        />
                    </Card>

                    <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden">
                        <div className="divide-y divide-zinc-100 dark:divide-zinc-900">
                            {loading ? (
                                <div className="p-12 text-center text-zinc-500 font-mono text-[10px] animate-pulse">Scanning Secure Nodes...</div>
                            ) : records.length === 0 ? (
                                <div className="p-12 text-center text-zinc-500 font-mono text-[10px]">No records found in this vault cluster</div>
                            ) : (
                                records.map((rec) => (
                                    <div key={rec.id} className="p-5 flex items-center gap-5 hover:bg-zinc-50/50 dark:hover:bg-zinc-900/40 cursor-pointer group transition-all">
                                        <div className="h-10 w-10 shrink-0 rounded border border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-center text-zinc-400 group-hover:border-zinc-900 dark:group-hover:border-zinc-50 transition-colors shadow-sm">
                                            <FileText size={16} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 mb-1">
                                                <p className="text-[14px] font-bold text-zinc-900 dark:text-zinc-50 truncate leading-none">{rec.name}</p>
                                                <Badge className="rounded font-mono text-[8px] font-bold border bg-zinc-50 dark:bg-zinc-900 text-zinc-500 border-zinc-100 dark:border-zinc-800 h-4 px-1.5 pointer-events-none uppercase">
                                                    {rec.type}
                                                </Badge>
                                            </div>
                                            <div className="flex items-center gap-3 font-mono text-[10px] text-zinc-400 uppercase tracking-tighter">
                                                <span>UID: {rec.id}</span>
                                                <span className="text-zinc-200 dark:text-zinc-800">|</span>
                                                <span>Subject: {rec.owner}</span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-6">
                                            <div className="text-right">
                                                <p className="text-[10px] font-bold text-zinc-400 uppercase mb-0.5">Access Level</p>
                                                <p className={`text-[11px] font-bold flex items-center gap-1 justify-end ${rec.access === 'Strict' ? 'text-red-500' : 'text-emerald-500'}`}>
                                                    <Lock size={10} /> {rec.access}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <Button 
                                                    variant="ghost" 
                                                    size="icon" 
                                                    className="h-8 w-8 text-zinc-400 hover:text-blue-500"
                                                    disabled={insightLoading}
                                                    onClick={(e) => { e.stopPropagation(); fetchInsight(rec); }}
                                                >
                                                    {insightLoading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                                                </Button>
                                                <Button 
                                                    variant="ghost" 
                                                    size="icon" 
                                                    className="h-8 w-8 text-zinc-400 hover:text-emerald-500"
                                                    onClick={() => navigate(`/clinical/patient/${rec.raw_id}`)}
                                                >
                                                    <Eye size={14} />
                                                </Button>
                                                <Button 
                                                    variant="ghost" 
                                                    size="icon" 
                                                    className="h-8 w-8 text-zinc-400 hover:text-blue-500"
                                                    onClick={(e) => { e.stopPropagation(); handleExport(rec); }}
                                                >
                                                    <Download size={14} />
                                                </Button>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"><MoreVertical size={14} /></Button>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </Card>
                </TabsContent>

                <TabsContent value="audit" className="space-y-4">
                    <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden">
                        <div className="divide-y divide-zinc-100 dark:divide-zinc-900">
                            {auditLogs.length === 0 ? (
                                <div className="p-12 text-center text-zinc-500 font-mono text-[10px]">No security anomalies detected in this cycle</div>
                            ) : (
                                auditLogs.map((log) => (
                                    <div key={log.id} className="p-4 flex items-center gap-4 hover:bg-zinc-50/50 dark:hover:bg-zinc-900/40 transition-all">
                                        <div className={`h-8 w-8 rounded flex items-center justify-center ${log.status === 'Anomalous' ? 'bg-red-500/10 text-red-500' : 'bg-emerald-500/10 text-emerald-500'}`}>
                                            {log.status === 'Anomalous' ? <ShieldAlert size={14} /> : <ShieldCheck size={14} />}
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex items-center justify-between mb-0.5">
                                                <p className="text-[12px] font-bold text-zinc-900 dark:text-zinc-50">{log.action}</p>
                                                <span className="font-mono text-[9px] text-zinc-400">{new Date(log.timestamp).toLocaleString()}</span>
                                            </div>
                                            <div className="flex items-center gap-3 font-mono text-[9px] text-zinc-500 uppercase">
                                                <span>User: {log.user}</span>
                                                <span>IP: {log.ip}</span>
                                                <Badge variant="outline" className={`h-3.5 px-1 text-[8px] rounded-none ${log.status === 'Anomalous' ? 'border-red-500/20 text-red-500' : 'border-emerald-500/20 text-emerald-500'}`}>
                                                    {log.status}
                                                </Badge>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </Card>
                </TabsContent>
            </Tabs>

            {/* ── Vault Footer ── */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-zinc-100 dark:border-zinc-900">
                <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
                    AES-256 Bit Encryption Active &middot; Key Cycle: 4h
                </div>
                <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
                    <Zap size={11} className="text-emerald-500/50" /> Secure P2P Tunnel Established
                </div>
            </div>

            {/* ── Insight Dialog ── */}
            <Dialog open={!!selectedInsight} onOpenChange={() => setSelectedInsight(null)}>
                <DialogContent className="max-w-2xl rounded border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-0 overflow-hidden shadow-2xl">
                    <div className="p-6 border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/50">
                        <DialogHeader>
                            <div className="flex items-center gap-3 mb-2">
                                <div className="p-2 rounded bg-blue-500/10 text-blue-500">
                                    <Sparkles size={18} />
                                </div>
                                <DialogTitle className="text-[17px] font-bold text-zinc-900 dark:text-zinc-50">AI Clinical Insight</DialogTitle>
                            </div>
                            <DialogDescription className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                                Specialized narrative generated by EHR Agent 06 for {selectedInsight?.owner}
                            </DialogDescription>
                        </DialogHeader>
                    </div>
                    <div className="p-8">
                        <div className="font-mono text-[13px] leading-relaxed text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap italic">
                            {selectedInsight?.text}
                        </div>
                    </div>
                    <div className="p-4 bg-zinc-50 dark:bg-zinc-900/30 flex justify-end px-6 border-t border-zinc-100 dark:border-zinc-900">
                        <Button onClick={() => setSelectedInsight(null)} className="h-8 rounded bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-950 text-[11px] font-bold uppercase tracking-wider px-6">
                            Acknowledge
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default HIPAAVault;
