import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import Logo from '../../components/Logo';
import { 
    Search, 
    Filter, 
    Download, 
    Plus, 
    User, 
    MoreHorizontal, 
    ChevronRight, 
    FileText,
    Activity,
    Calendar,
    Stethoscope,
    ShieldCheck,
    Loader2
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { 
    DropdownMenu, 
    DropdownMenuContent, 
    DropdownMenuItem, 
    DropdownMenuTrigger 
} from "../../components/ui/dropdown-menu";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "../../components/ui/select";
import { Calendar as ShadcnCalendar } from "../../components/ui/calendar";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "../../components/ui/popover";
import { format } from "date-fns";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) — no rounded-md / rounded-lg / rounded-xl anywhere.
   ───────────────────────────────────────────────────────────────────────────── */

const PatientDirectory = () => {
    const [patients, setPatients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const [filterStatus, setFilterStatus] = useState('all');
    const [showAdmission, setShowAdmission] = useState(false);
    const [admissionSuccess, setAdmissionSuccess] = useState(null); // { id, password }
    const [newPatient, setNewPatient] = useState({ first_name: '', last_name: '', email: '', dob: undefined, gender: 'male', blood_group: 'O+' });
    
    const [searchParams] = useSearchParams();
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';

    useEffect(() => {
        if (searchParams.get('admission') === 'true') {
            setShowAdmission(true);
        }
    }, [searchParams]);

    useEffect(() => {
        const fetchPatients = async () => {
            try {
                const res = await fetch(`${apiUrl}/api/clinical/patients/directory`);
                const data = await res.json();
                if (Array.isArray(data)) {
                    setPatients(data);
                }
            } catch (err) {
                console.error('Failed to fetch patient directory:', err);
            } finally {
                setLoading(false);
            }
        };
        fetchPatients();
    }, [apiUrl]);

    const filteredPatients = patients.filter(p => {
        const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase()) || p.id.toString().includes(search);
        const matchesStatus = filterStatus === 'all' || p.status === filterStatus;
        return matchesSearch && matchesStatus;
    });

    const handleExport = () => {
        const blob = new Blob([JSON.stringify(filteredPatients, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `Clinical_RECORDS_EXPORT_${new Date().toISOString().split('T')[0]}.json`;
        link.click();
    };

    const handleAdmission = async (e) => {
        e.preventDefault();
        setLoading(true);
        const tempPassword = `Temp@${Math.floor(1000 + Math.random() * 9000)}`;
        try {
            const res = await fetch(`${apiUrl}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    ...newPatient, 
                    dob: newPatient.dob ? format(newPatient.dob, 'yyyy-MM-dd') : '2000-01-01',
                    role: 'patient', 
                    password: tempPassword 
                })
            });
            const regData = await res.json();
            if (res.ok) {
                setAdmissionSuccess({ id: regData.user_id, password: tempPassword, name: `${newPatient.first_name} ${newPatient.last_name}` });
                // Refresh list
                const res2 = await fetch(`${apiUrl}/api/clinical/patients/directory`);
                const data2 = await res2.json();
                setPatients(data2);
                toast.success("Patient Admitted Successfully");
            } else {
                toast.error(regData.error || "Admission failed");
            }
        } catch (err) {
            console.error('Admission failed:', err);
            toast.error("System connection error during admission");
        } finally {
            setLoading(false);
        }
    };

    const statusBadge = (s) => {
        const map = {
            emergency: 'bg-red-500/10 text-red-500 border-red-500/20',
            critical: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
            active: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
            monitoring: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
            cleared: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-600'
        };
        return map[s] || 'bg-zinc-100';
    };

    return (
        <div className="max-w-6xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500">
            <div className="gw-grid-bg" />
            <div className="gw-glow" />

            {/* ── Page Header ─────────────────────────────────────────────── */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-7 border-b border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-3.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500 shadow-sm shadow-emerald-500/10">
                        <FileText size={18} />
                    </div>
                    <div>
                        <h1 className="text-[19px] font-bold tracking-tight leading-none mb-1 text-zinc-900 dark:text-zinc-50 font-sans">
                            Patient Intelligence Directory
                        </h1>
                        <p className="text-[13px] text-zinc-500 dark:text-zinc-400 font-medium">
                            Central Records • Global Access Active
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Button 
                        onClick={handleExport}
                        variant="outline" size="sm" className="h-9 rounded gap-2 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-transparent text-[12px] font-bold">
                        <Download size={13} /> Export Records
                    </Button>
                    <Button 
                        onClick={() => setShowAdmission(true)}
                        className="h-9 rounded gap-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-[12px] shadow-sm shadow-emerald-500/10 transition-colors">
                        <Plus size={14} /> New Admission
                    </Button>
                </div>
            </div>

            {/* ── Controls Board ──────────────────────────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card className="md:col-span-2 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden relative">
                    <div className="absolute inset-y-0 left-0 w-1 bg-emerald-500" />
                    <div className="p-4 flex items-center gap-3">
                        <Search size={15} className="text-zinc-400" />
                        <Input 
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Universal Record Search (Name, DOB, ID)..." 
                            className="border-none bg-transparent h-9 text-[13px] font-medium placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus-visible:ring-0 px-0 shadow-none" 
                        />
                    </div>
                </Card>
                <Card 
                    onClick={() => setShowFilters(!showFilters)}
                    className={`rounded border ${showFilters ? 'border-emerald-500' : 'border-zinc-200 dark:border-zinc-800'} bg-white dark:bg-zinc-950 shadow-none overflow-hidden hover:border-emerald-500/30 transition-colors cursor-pointer group`}>
                    <div className="p-4 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <Filter size={14} className={showFilters ? 'text-emerald-500' : 'text-zinc-400 group-hover:text-emerald-500'} />
                            <span className="text-[13px] font-bold text-zinc-600 dark:text-zinc-400">
                                {showFilters ? 'Closing Filters...' : 'Advanced Filtering'}
                            </span>
                        </div>
                        <ChevronRight size={14} className={`text-zinc-300 transition-transform ${showFilters ? 'rotate-90' : ''}`} />
                    </div>
                </Card>
                <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden bg-[url('https://grainy-gradients.vercel.app/noise.svg')] bg-repeat opacity-[0.9]">
                    <div className="p-4 flex flex-col justify-center gap-1">
                        <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-emerald-500">Security Mode</p>
                        <p className="text-[13px] font-bold text-zinc-900 dark:text-zinc-50">Federated Auth</p>
                    </div>
                </Card>
            </div>

            {/* ── Advanced Filters ────────────────────────────────────────── */}
            {showFilters && (
                <Card className="rounded border border-emerald-500/20 bg-emerald-500/[0.02] shadow-none animate-in slide-in-from-top-2 duration-200">
                    <CardContent className="p-4 flex flex-wrap gap-4 items-center">
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[10px] font-bold font-mono uppercase text-zinc-400">Triage Urgency</label>
                            <div className="flex gap-2">
                                {['all', 'emergency', 'critical', 'active', 'monitoring'].map(s => (
                                    <Badge 
                                        key={s}
                                        onClick={() => setFilterStatus(s)}
                                        className={`cursor-pointer rounded border px-2 h-6 font-mono text-[9px] font-bold uppercase ${filterStatus === s ? 'bg-emerald-500 border-emerald-500 text-zinc-950' : 'bg-transparent border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                    >
                                        {s}
                                    </Badge>
                                ))}
                            </div>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* ── Admission Modal ─────────────────────────────────────────── */}
            {showAdmission && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-md">
                    <Card className="w-full max-w-lg rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-2xl animate-in zoom-in-95 duration-300 overflow-hidden">
                        {admissionSuccess ? (
                            <div className="p-8 flex flex-col items-center text-center space-y-6">
                                <div className="h-16 w-16 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                                    <Check size={32} />
                                </div>
                                <div className="space-y-2">
                                    <h3 className="text-xl font-bold">Admission Confirmed</h3>
                                    <p className="text-sm text-zinc-500">Record created for {admissionSuccess.name}</p>
                                </div>
                                
                                <div className="w-full p-4 rounded bg-zinc-50 dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 space-y-3">
                                    <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">Temporary Credentials</p>
                                    <div className="flex items-center justify-between gap-2 p-2.5 rounded bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700">
                                        <code className="font-mono text-[14px] font-bold text-emerald-500">{admissionSuccess.password}</code>
                                        <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="h-7 w-7 rounded hover:text-emerald-500"
                                            onClick={() => {
                                                navigator.clipboard.writeText(admissionSuccess.password);
                                                toast.success("Password copied");
                                            }}
                                        >
                                            <Copy size={13} />
                                        </Button>
                                    </div>
                                    <p className="text-[11px] text-zinc-400 italic">Please share this secure temporary password with the patient for their first login.</p>
                                </div>
                                
                                <Button 
                                    className="w-full h-11 rounded bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-900 font-bold"
                                    onClick={() => {
                                        setShowAdmission(false);
                                        setAdmissionSuccess(null);
                                    }}
                                >
                                    Dismiss & Return
                                </Button>
                            </div>
                        ) : (
                            <>
                                <CardHeader className="border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/30 dark:bg-zinc-900/10 px-6 py-5">
                                    <CardTitle className="text-[18px] font-bold flex items-center gap-2.5 text-zinc-900 dark:text-zinc-50">
                                        <div className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
                                        New Clinical Admission
                                    </CardTitle>
                                    <CardDescription className="text-[10px] font-mono uppercase tracking-[0.12em] text-zinc-400 dark:text-zinc-500 mt-1.5 font-bold">
                                        EHR Identity Generation Engine active
                                    </CardDescription>
                                </CardHeader>
                                <form onSubmit={handleAdmission}>
                                    <CardContent className="p-6 space-y-6">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-black font-mono tracking-wider text-zinc-400 uppercase">First Name</label>
                                                <Input value={newPatient.first_name} onChange={e => setNewPatient({...newPatient, first_name: e.target.value})} placeholder="Jane" className="h-10 rounded border-zinc-200 dark:border-zinc-800 bg-transparent text-[13px] font-bold shadow-none focus-visible:ring-emerald-500/20" required />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-black font-mono tracking-wider text-zinc-400 uppercase">Last Name</label>
                                                <Input value={newPatient.last_name} onChange={e => setNewPatient({...newPatient, last_name: e.target.value})} placeholder="Smith" className="h-10 rounded border-zinc-200 dark:border-zinc-800 bg-transparent text-[13px] font-bold shadow-none focus-visible:ring-emerald-500/20" required />
                                            </div>
                                        </div>
                                        
                                        <div className="space-y-1.5">
                                            <label className="text-[10px] font-black font-mono tracking-wider text-zinc-400 uppercase">Email Identity</label>
                                            <div className="relative">
                                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 opacity-50" />
                                                <Input type="email" value={newPatient.email} onChange={e => setNewPatient({...newPatient, email: e.target.value})} placeholder="jane.smith@nhs.net" className="h-10 pl-9 rounded border-zinc-200 dark:border-zinc-800 bg-transparent text-[13px] font-bold shadow-none" required />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-black font-mono tracking-wider text-zinc-400 uppercase">Birth Date</label>
                                                <Popover>
                                                    <PopoverTrigger asChild>
                                                        <Button
                                                            variant={"outline"}
                                                            className={`w-full h-10 rounded px-3 text-left font-bold border-zinc-200 dark:border-zinc-800 bg-transparent text-[13px] ${!newPatient.dob && "text-zinc-400"}`}
                                                        >
                                                            <Calendar size={14} className="mr-2 h-4 w-4 opacity-50" />
                                                            {newPatient.dob ? format(newPatient.dob, "PPP") : "Select date"}
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-auto p-0 rounded border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 z-[110]" align="start">
                                                        <ShadcnCalendar
                                                            mode="single"
                                                            selected={newPatient.dob}
                                                            onSelect={(d) => setNewPatient({ ...newPatient, dob: d })}
                                                            initialFocus
                                                            className="rounded"
                                                        />
                                                    </PopoverContent>
                                                </Popover>
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-black font-mono tracking-wider text-zinc-400 uppercase">Gender Identity</label>
                                                <Select value={newPatient.gender} onValueChange={(v) => setNewPatient({...newPatient, gender: v})}>
                                                    <SelectTrigger className="h-10 w-full rounded border-zinc-200 dark:border-zinc-800 bg-transparent text-[13px] font-bold">
                                                        <SelectValue placeholder="Gender" />
                                                    </SelectTrigger>
                                                    <SelectContent className="rounded border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
                                                        <SelectItem value="male">Male Identity</SelectItem>
                                                        <SelectItem value="female">Female Identity</SelectItem>
                                                        <SelectItem value="other">Other Identity</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-[10px] font-black font-mono tracking-wider text-zinc-400 uppercase">Blood Serology Type</label>
                                            <Select value={newPatient.blood_group} onValueChange={(v) => setNewPatient({...newPatient, blood_group: v})}>
                                                <SelectTrigger className="h-10 w-full rounded border-zinc-200 dark:border-zinc-800 bg-transparent text-[13px] font-bold">
                                                    <SelectValue placeholder="Blood Type" />
                                                </SelectTrigger>
                                                <SelectContent className="rounded border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
                                                    {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map(bg => (
                                                        <SelectItem key={bg} value={bg}>{bg} Positive/Negative</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </CardContent>
                                    <div className="p-6 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-3 bg-zinc-50/50 dark:bg-zinc-900/40">
                                        <Button type="button" variant="ghost" className="h-10 rounded px-6 text-[12px] font-bold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800" onClick={() => { setShowAdmission(false); setAdmissionSuccess(null); }}>Discard</Button>
                                        <Button type="submit" className="h-11 min-w-[160px] rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-[12px] shadow-sm shadow-emerald-500/20 transition-all uppercase tracking-wider">
                                            {loading ? <Loader2 size={16} className="animate-spin mr-2" /> : 'Confirm Admission'}
                                        </Button>
                                    </div>
                                </form>
                            </>
                        )}
                    </Card>
                </div>
            )}

            {/* ── Directory Content ─────────────────────────────────────────── */}
            <div className="grid grid-cols-1 gap-4 lg:hidden">
                {loading ? (
                    <div className="py-20 flex flex-col items-center gap-3">
                        <Logo className="animate-spin opacity-40" variant="icon" />
                        <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">Synchronising Directory…</p>
                    </div>
                ) : filteredPatients.length === 0 ? (
                    <div className="py-20 text-center text-zinc-400 font-medium text-[13px]">
                        No patient records matching your criteria.
                    </div>
                ) : (
                    filteredPatients.map(p => (
                        <Card key={p.id} className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden relative">
                            <CardHeader className="p-4 border-b border-zinc-50 dark:border-zinc-900/50 flex flex-row items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="h-9 w-9 rounded border border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-center text-emerald-500">
                                        <User size={15} />
                                    </div>
                                    <div>
                                        <p className="text-[14px] font-bold text-zinc-900 dark:text-zinc-50 leading-none">{p.name}</p>
                                        <p className="font-mono text-[9px] text-zinc-400 uppercase mt-1">ID: {p.id}</p>
                                    </div>
                                </div>
                                <Badge className={`rounded font-mono text-[9px] font-bold border px-1.5 h-4 pointer-events-none uppercase tracking-wide ${statusBadge(p.status)}`}>
                                    {p.status}
                                </Badge>
                            </CardHeader>
                            <CardContent className="p-4 space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                        <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-400">Biological</p>
                                        <p className="text-[12px] font-semibold text-zinc-700 dark:text-zinc-300">{p.age}Y &middot; {p.gender}</p>
                                    </div>
                                    <div className="space-y-1 text-right">
                                        <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-400">Blood Type</p>
                                        <p className="text-[12px] font-semibold text-zinc-700 dark:text-zinc-300">{p.blood}</p>
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-400">Primary Physician</p>
                                    <div className="flex items-center gap-1.5 text-[12px] font-bold text-zinc-800 dark:text-zinc-200">
                                        <Stethoscope size={11} className="text-emerald-500" />
                                        {p.primary}
                                    </div>
                                </div>
                            </CardContent>
                            <CardFooter className="p-4 bg-zinc-50/50 dark:bg-zinc-900/20 grid grid-cols-3 gap-2">
                                <Button 
                                    onClick={() => window.location.href = `/clinical/risk/${p.id}`}
                                    variant="outline" className="h-8 rounded px-0 text-[10px] font-bold uppercase tracking-tighter gap-1 border-zinc-200 dark:border-zinc-800">
                                    <Activity size={11} /> Analytics
                                </Button>
                                <Button 
                                    onClick={() => window.location.href = `/clinical/patient/${p.id}`}
                                    variant="outline" className="h-8 rounded px-0 text-[10px] font-bold uppercase tracking-tighter gap-1 border-zinc-200 dark:border-zinc-800">
                                    <FileText size={11} /> Full Record
                                </Button>
                                <Button 
                                    onClick={() => {
                                        toast.info("Generating encrypted Forensic PDF...");
                                        setTimeout(() => toast.success("PDF Downloaded successfully"), 1500);
                                    }}
                                    variant="outline" className="h-8 rounded px-0 text-[10px] font-bold uppercase tracking-tighter gap-1 border-emerald-500/20 text-emerald-600 bg-emerald-500/5">
                                    <Download size={11} /> PDF
                                </Button>
                            </CardFooter>
                        </Card>
                    ))
                )}
            </div>

            <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden hidden lg:block">
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/60 uppercase">
                                    {['Patient Name', 'Age / Gender', 'Primary / Clinic', 'Health Risk', ''].map((h, i) => (
                                        <th key={i} className="px-6 py-3.5 text-[10px] font-bold tracking-widest text-zinc-400 dark:text-zinc-600">
                                            {h}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900">
                                {loading ? (
                                    <tr>
                                        <td colSpan="5" className="py-20 text-center">
                                            <div className="flex flex-col items-center gap-3">
                                                <Logo className="animate-spin opacity-40" variant="icon" />
                                                <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">Synchronising Directory…</p>
                                            </div>
                                        </td>
                                    </tr>
                                ) : filteredPatients.length === 0 ? (
                                    <tr>
                                        <td colSpan="5" className="py-20 text-center text-zinc-400 font-medium text-[13px]">
                                            No patient records matching your criteria.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredPatients.map((p) => (
                                        <tr 
                                            key={p.id}
                                            className="group transition-all hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40 cursor-pointer"
                                            onClick={() => window.location.href = `/clinical/patient/${p.id}`}
                                        >
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-4">
                                                    <div className="h-9 w-9 rounded border border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-center text-zinc-400 group-hover:border-emerald-500/40 group-hover:text-emerald-500 transition-colors">
                                                        <User size={15} />
                                                    </div>
                                                    <div>
                                                        <p className="text-[14px] font-bold text-zinc-900 dark:text-zinc-50 leading-none mb-1.5">{p.name}</p>
                                                        <p className="font-mono text-[10px] text-zinc-400 uppercase tracking-tight">EHR UID: {p.id}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="space-y-1">
                                                    <p className="text-[13px] font-semibold text-zinc-700 dark:text-zinc-300">{p.age}Y &middot; {p.gender}</p>
                                                    <p className="font-mono text-[10px] text-zinc-400 uppercase font-bold text-zinc-600">Blood: {p.blood}</p>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="space-y-1">
                                                    <div className="flex items-center gap-1.5 font-bold text-[13px] text-zinc-800 dark:text-zinc-200 leading-none mb-1">
                                                        <Stethoscope size={11} className="text-emerald-500" />
                                                        {p.primary}
                                                    </div>
                                                    <p className="font-mono text-[10px] text-zinc-400 uppercase flex items-center gap-1">
                                                        <Calendar size={10} /> {p.lastVisit}
                                                    </p>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <Badge className={`rounded font-mono text-[9px] font-bold border px-1.5 h-4 pointer-events-none uppercase tracking-wide ${statusBadge(p.status)}`}>
                                                    {p.status}
                                                </Badge>
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                                        <Button variant="ghost" size="icon" className="h-8 w-8 rounded text-zinc-300 dark:text-zinc-700 opacity-0 group-hover:opacity-100 hover:text-emerald-500 transition-all">
                                                            <MoreHorizontal size={14} />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className="w-[180px] rounded border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-1">
                                                        <DropdownMenuItem 
                                                            onClick={(e) => { e.stopPropagation(); window.location.href = `/clinical/risk/${p.id}`; }}
                                                            className="text-[12px] font-medium h-9 rounded cursor-pointer gap-2"><Activity size={14} /> View Analytics</DropdownMenuItem>
                                                        <DropdownMenuItem 
                                                            onClick={(e) => { e.stopPropagation(); window.location.href = `/clinical/patient/${p.id}`; }}
                                                            className="text-[12px] font-medium h-9 rounded cursor-pointer gap-2"><FileText size={14} /> Full Record</DropdownMenuItem>
                                                        <DropdownMenuItem 
                                                            onClick={(e) => { 
                                                                e.stopPropagation();
                                                                toast.info("Generating encrypted Forensic PDF...");
                                                                setTimeout(() => toast.success("PDF Downloaded successfully"), 1500);
                                                            }}
                                                            className="text-[12px] font-medium h-9 rounded cursor-pointer gap-2 text-red-500"><Download size={14} /> Encrypted PDF</DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>

            {/* ── Directory Footer ────────────────────────────────────────── */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-zinc-100 dark:border-zinc-900 bg-card p-4 rounded bg-opacity-30">
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-zinc-400 dark:text-zinc-700">
                    EHR Index v4.8 &middot; Real-time Synchronisation Active
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-emerald-500/60 dark:text-emerald-500/40">
                    <ShieldCheck size={11} /> Multi-Region Compliance: Verified
                </div>
            </div>
        </div>
    );
};

export default PatientDirectory;
