import React, { useState, useEffect, useCallback } from 'react';
import Logo from '../../components/Logo';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { useAuth } from '../../context/AuthContext';
import { Link } from 'react-router-dom';
import { 
    Calendar as CalendarIcon, 
    Clock, 
    User, 
    ChevronLeft, 
    ChevronRight, 
    Plus, 
    MoreVertical, 
    Phone, 
    Video, 
    MapPin, 
    Search,
    Stethoscope,
    Activity,
    RefreshCw,
    HeartPulse,
    ArrowRight,
} from 'lucide-react';
import { 
    Sheet, 
    SheetContent, 
    SheetHeader, 
    SheetTitle, 
    SheetDescription 
} from "../../components/ui/sheet";

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) — no rounded-md / rounded-lg / rounded-xl anywhere.
   ───────────────────────────────────────────────────────────────────────────── */

const ClinicalAppointments = () => {
    const [appointments, setAppointments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedAppointment, setSelectedAppointment] = useState(null);
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [stats, setStats] = useState({ total: 0, confirmed: 0, pending: 0, urgent: 0 });
    const [refreshing, setRefreshing] = useState(false);
    const { user } = useAuth();

    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';

    const fetchAppointments = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        try {
            const res = await fetch(`${apiUrl}/api/clinical/queue`);
            const data = await res.json();
            
            if (data.queue) {
                const mapped = data.queue.map(item => {
                    // Map triage tier to urgency label
                    const tierMap = { 1: 'emergency', 2: 'urgent', 3: 'routine', 4: 'routine', 5: 'routine' };
                    const urgency = tierMap[item.triage_tier] || 'routine';
                    
                    // Determine type from complaint / status
                    let type = 'Consultation';
                    if (item.complaint?.toLowerCase().includes('follow')) type = 'Follow-up';
                    else if (urgency === 'emergency') type = 'Emergency Review';
                    else if (urgency === 'urgent') type = 'Urgent Review';
                    else if (item.complaint?.toLowerCase().includes('lab')) type = 'Lab Results';
                    else if (item.complaint?.toLowerCase().includes('triage')) type = 'Triage Follow-up';
                    
                    return {
                        id: item.appointment_id,
                        patient: item.patient_name,
                        patientId: item.patient_id,
                        mrn: item.patient_mrn,
                        age: item.patient_age,
                        gender: item.patient_gender,
                        time: item.time || '—',
                        type,
                        status: item.status,
                        urgency,
                        doctorName: item.doctor_name,
                        doctorId: item.doctor_id,
                        complaint: item.complaint,
                        waitTime: item.wait_time,
                        heartRate: item.heartRate,
                        bp: item.bp,
                        triageTier: item.triage_tier,
                        priorityScore: item.priority_score,
                        notes: item.notes,
                    };
                });
                
                setAppointments(mapped);
                setStats({
                    total: mapped.length,
                    confirmed: mapped.filter(a => a.status === 'confirmed' || a.status === 'scheduled').length,
                    pending: mapped.filter(a => a.status === 'pending' || a.status === 'in_progress').length,
                    urgent: mapped.filter(a => a.urgency === 'urgent' || a.urgency === 'emergency').length,
                });
            }
        } catch (err) {
            console.error('Appointments fetch error:', err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [apiUrl]);

    useEffect(() => {
        fetchAppointments();
    }, [fetchAppointments]);

    const handleAppointmentClick = (appt) => {
        setSelectedAppointment(appt);
        setIsDrawerOpen(true);
    };

    const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

    return (
        <div className="max-w-6xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500">
            
            <div className="gw-grid-bg" />
            <div className="gw-glow" />

            {/* ── Page header ─────────────────────────────────────────────────── */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-7 border-b border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-3.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
                        <CalendarIcon size={18} />
                    </div>
                    <div>
                        <h1 className="text-[19px] font-bold tracking-tight leading-none mb-1 text-zinc-900 dark:text-zinc-50">
                            Clinical Schedule
                        </h1>
                        <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
                            {today} · {appointments.length} sessions
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => fetchAppointments(true)}
                        disabled={refreshing}
                        className="h-9 w-9 rounded text-zinc-400 hover:text-emerald-500 hover:bg-emerald-500/10 transition-colors"
                    >
                        <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                    </Button>
                    <Button variant="outline" size="sm" className="h-9 rounded gap-1.5 border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent text-zinc-600 dark:text-zinc-300 text-[12px] font-semibold">
                        <CalendarIcon size={14} /> Month View
                    </Button>
                </div>
            </div>

            {/* ── Main Schedule Content ───────────────────────────────────────── */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                
                {/* MyScheduleCalendar Section */}
                <Card className="lg:col-span-2 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
                    <CardHeader className="flex flex-row items-center justify-between px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
                        <CardTitle className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
                            Daily Agenda
                        </CardTitle>
                        <div className="flex items-center gap-1">
                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400 px-2">Today</span>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        {loading ? (
                            <div className="flex flex-col items-center justify-center py-20 gap-3 text-zinc-400 dark:text-zinc-600">
                                <Logo className="animate-spin" variant="icon" />
                                <p className="font-mono text-[12px] uppercase tracking-[0.15em]">Synchronising Schedule…</p>
                            </div>
                        ) : appointments.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-20 gap-3 text-zinc-400 dark:text-zinc-600">
                                <CalendarIcon size={32} opacity={0.3} />
                                <p className="font-mono text-[11px] uppercase tracking-widest">No Appointments Today</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                                {appointments.map((appt) => (
                                    <div 
                                        key={appt.id} 
                                        onClick={() => handleAppointmentClick(appt)}
                                        className="flex items-center gap-4 px-6 py-5 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer transition-all group"
                                    >
                                        <div className="w-16 flex flex-col items-center">
                                            <span className="font-mono text-[13px] font-bold text-zinc-700 dark:text-zinc-300 group-hover:text-emerald-500 transition-colors">
                                                {appt.time}
                                            </span>
                                            <span className="font-mono text-[9px] text-zinc-400 uppercase">
                                                {appt.waitTime != null ? `~${appt.waitTime}m` : ''}
                                            </span>
                                        </div>
                                        
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 mb-0.5">
                                                <p className="text-[14px] font-bold text-zinc-900 dark:text-zinc-50 leading-none truncate underline-offset-4 group-hover:underline decoration-emerald-500/30">
                                                    {appt.patient}
                                                </p>
                                                <Badge className={`rounded font-mono text-[8px] font-bold border h-4 px-1.5 uppercase tracking-wide pointer-events-none ${
                                                    appt.urgency === 'emergency' ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                                                    appt.urgency === 'urgent' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
                                                    'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                                                }`}>
                                                    {appt.urgency}
                                                </Badge>
                                                <Badge className={`rounded font-mono text-[8px] font-bold border h-4 px-1.5 uppercase pointer-events-none ${
                                                    appt.status === 'confirmed' || appt.status === 'scheduled' 
                                                        ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' 
                                                        : appt.status === 'in_progress'
                                                            ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                                                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 border-zinc-200 dark:border-zinc-700'
                                                }`}>
                                                    {appt.status}
                                                </Badge>
                                            </div>
                                            <p className="text-[12px] text-zinc-500 dark:text-zinc-400 font-medium truncate">
                                                {appt.type} · {appt.complaint?.substring(0, 50) || 'Standard'}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-3 shrink-0">
                                            {/* Vitals quick glance */}
                                            {appt.heartRate && appt.heartRate !== '--' && (
                                                <div className="hidden md:flex items-center gap-1 font-mono text-[10px] text-zinc-400">
                                                    <HeartPulse size={10} className="text-emerald-500" />
                                                    {appt.heartRate}
                                                </div>
                                            )}
                                            <div className="flex -space-x-1">
                                                <div className="w-6 h-6 rounded-full border-2 border-white dark:border-zinc-900 bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-[10px] font-bold text-zinc-500">
                                                    AI
                                                </div>
                                            </div>
                                            <ArrowRight size={14} className="text-zinc-300 dark:text-zinc-700 group-hover:text-emerald-500 transition-colors" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                        <div className="p-4 bg-zinc-50/50 dark:bg-zinc-950/40 border-t border-zinc-100 dark:border-zinc-800">
                             <Button variant="ghost" className="w-full h-9 rounded text-[12px] font-semibold text-zinc-500 hover:text-emerald-500 transition-colors">
                                View Completed Sessions
                             </Button>
                        </div>
                    </CardContent>
                </Card>

                {/* Agenda Sidebar Info */}
                <div className="space-y-4">
                    <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
                        <div className="h-1 bg-emerald-500" />
                        <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
                            <CardTitle className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-zinc-400 dark:text-zinc-500">
                                Station Metrics
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-5 space-y-5">
                            <div className="space-y-1">
                                <div className="flex items-center justify-between text-[13px] font-bold">
                                    <span className="text-zinc-500 dark:text-zinc-400 font-medium">Queue Progress</span>
                                    <span className="text-zinc-900 dark:text-zinc-50">
                                        {stats.total > 0 ? Math.round(((stats.total - stats.pending) / stats.total) * 100) : 0}%
                                    </span>
                                </div>
                                <div className="h-1 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                                    <div 
                                        className="h-full bg-emerald-500 transition-all duration-500" 
                                        style={{ width: `${stats.total > 0 ? ((stats.total - stats.pending) / stats.total) * 100 : 0}%` }} 
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <p className="font-mono text-[10px] text-zinc-400 uppercase mb-1">Total Sessions</p>
                                    <p className="text-[15px] font-bold text-zinc-900 dark:text-zinc-50">{stats.total}</p>
                                </div>
                                <div>
                                    <p className="font-mono text-[10px] text-zinc-400 uppercase mb-1">Urgent</p>
                                    <p className="text-[15px] font-bold text-red-500">{stats.urgent}</p>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <p className="font-mono text-[10px] text-zinc-400 uppercase mb-1">Confirmed</p>
                                    <p className="text-[15px] font-bold text-emerald-500">{stats.confirmed}</p>
                                </div>
                                <div>
                                    <p className="font-mono text-[10px] text-zinc-400 uppercase mb-1">In Progress</p>
                                    <p className="text-[15px] font-bold text-blue-500">{stats.pending}</p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {stats.urgent > 0 && (
                        <Card className="rounded border border-red-500/20 bg-red-500/[0.03] shadow-none">
                            <CardContent className="p-5 flex items-start gap-3">
                                <div className="h-8 w-8 rounded border border-red-500/20 bg-red-500/10 text-red-500 flex items-center justify-center shrink-0">
                                    <Clock size={14} className="animate-pulse" />
                                </div>
                                <div>
                                    <p className="text-[13px] font-bold text-red-600 dark:text-red-400">{stats.urgent} Urgent Case{stats.urgent > 1 ? 's' : ''}</p>
                                    <p className="text-[11px] text-red-500/70 leading-relaxed mt-0.5">
                                        {stats.urgent} patient{stats.urgent > 1 ? 's' : ''} flagged with elevated triage priority. Immediate attention may be required.
                                    </p>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </div>
            </div>

            {/* ── AppointmentDrawer (Sheet) ───────────────────────────────────── */}
            <Sheet open={isDrawerOpen} onOpenChange={setIsDrawerOpen}>
                <SheetContent side="right" className="w-[400px] sm:w-[500px] border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-0 overflow-y-auto">
                    {selectedAppointment && (
                        <div className="h-full flex flex-col">
                            <SheetHeader className="px-8 pt-10 pb-8 border-b border-zinc-100 dark:border-zinc-900 space-y-4">
                                <div className="flex items-center justify-between">
                                    <Badge className={`rounded font-mono text-[9px] font-bold border h-5 px-2 pointer-events-none ${
                                        selectedAppointment.urgency === 'emergency' ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                                        selectedAppointment.urgency === 'urgent' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
                                        'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                                    }`}>
                                        {selectedAppointment.urgency?.toUpperCase()} SESSION
                                    </Badge>
                                    <span className="font-mono text-[10px] text-zinc-400 uppercase tracking-widest">{selectedAppointment.mrn}</span>
                                </div>
                                <div>
                                    <SheetTitle className="text-[26px] font-bold tracking-tight text-zinc-900 dark:text-zinc-50 font-sans">
                                        {selectedAppointment.patient}
                                    </SheetTitle>
                                    <SheetDescription className="text-[13px] text-zinc-500 font-medium">
                                        {selectedAppointment.type} · Scheduled at {selectedAppointment.time}
                                    </SheetDescription>
                                </div>
                            </SheetHeader>

                            <div className="flex-1 p-8 space-y-12">
                                {/* Patient Info Grid */}
                                <div className="space-y-5">
                                    <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-400 dark:text-zinc-600 flex items-center gap-2">
                                        <User size={12} /> Clinical Context
                                    </h3>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="p-4 rounded border border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40">
                                            <p className="text-[9px] font-bold text-zinc-400 uppercase mb-1.5">Age / Gender</p>
                                            <p className="font-mono text-[14px] font-bold text-zinc-900 dark:text-zinc-50">
                                                {selectedAppointment.age || '—'}Y · {selectedAppointment.gender || '—'}
                                            </p>
                                        </div>
                                        <div className="p-4 rounded border border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40">
                                            <p className="text-[9px] font-bold text-zinc-400 uppercase mb-1.5">Vitals</p>
                                            <p className="font-mono text-[14px] font-bold text-emerald-500">
                                                HR {selectedAppointment.heartRate || '—'} · BP {selectedAppointment.bp || '—'}
                                            </p>
                                        </div>
                                        <div className="p-4 rounded border border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40">
                                            <p className="text-[9px] font-bold text-zinc-400 uppercase mb-1.5">Doctor</p>
                                            <p className="font-mono text-[13px] font-bold text-zinc-900 dark:text-zinc-50 truncate">
                                                {selectedAppointment.doctorName || 'TBC'}
                                            </p>
                                        </div>
                                        <div className="p-4 rounded border border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40">
                                            <p className="text-[9px] font-bold text-zinc-400 uppercase mb-1.5">Priority</p>
                                            <p className="font-mono text-[14px] font-bold text-amber-500">
                                                Score: {selectedAppointment.priorityScore || '—'}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {/* Chief Complaint */}
                                {selectedAppointment.complaint && (
                                    <div className="p-5 rounded border border-emerald-500/20 bg-emerald-500/[0.03] space-y-2.5 relative overflow-hidden">
                                        <div className="absolute top-0 right-0 p-2 opacity-10">
                                            <Stethoscope size={40} />
                                        </div>
                                        <h3 className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-widest">Chief Complaint</h3>
                                        <p className="text-[12px] text-zinc-600 dark:text-zinc-400 leading-relaxed font-medium italic">
                                            "{selectedAppointment.complaint}"
                                        </p>
                                    </div>
                                )}

                                {/* Communication Hub */}
                                <div className="space-y-5">
                                    <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-400 dark:text-zinc-600 flex items-center gap-2">
                                        <MapPin size={12} /> Communication Hub
                                    </h3>
                                    <div className="space-y-2.5">
                                        <Button variant="outline" className="w-full justify-between h-12 rounded px-4 text-[13px] border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/30 transition-all group">
                                            <div className="flex items-center gap-3">
                                                <Video size={16} className="text-emerald-500 group-hover:scale-110 transition-transform" />
                                                <span className="font-semibold">Join Virtual Exam Room</span>
                                            </div>
                                            <ChevronRight size={14} className="text-zinc-300" />
                                        </Button>
                                        <Button variant="outline" className="w-full justify-between h-12 rounded px-4 text-[13px] border-zinc-200 dark:border-zinc-800 hover:border-blue-500/30 transition-all group">
                                            <div className="flex items-center gap-3">
                                                <Phone size={16} className="text-blue-500 group-hover:scale-110 transition-transform" />
                                                <span className="font-semibold">Direct Voice Line</span>
                                            </div>
                                            <ChevronRight size={14} className="text-zinc-300" />
                                        </Button>
                                    </div>
                                </div>
                            </div>

                            <div className="p-8 border-t border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-950/50 mt-auto space-y-3">
                                <Button 
                                    className="w-full h-12 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-[14px] shadow-xl shadow-emerald-500/10"
                                    asChild
                                >
                                    <Link to={`/clinical/patient/${selectedAppointment.patientId || selectedAppointment.id}`}>
                                        Open Patient EHR
                                    </Link>
                                </Button>
                                <p className="text-center text-[10px] text-zinc-400 mt-4 font-mono font-semibold uppercase tracking-tight">
                                    HIPAA &middot; Audit Trail Active &middot; Secure P2P
                                </p>
                            </div>
                        </div>
                    )}
                </SheetContent>
            </Sheet>
        </div>
    );
};

export default ClinicalAppointments;
