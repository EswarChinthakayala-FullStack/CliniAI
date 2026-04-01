import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Input } from '../../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select';
import Logo from '../../components/Logo';
import { 
    Calendar, 
    Clock, 
    Plus, 
    Search, 
    ChevronLeft, 
    ChevronRight, 
    MoreHorizontal, 
    User, 
    Stethoscope, 
    DoorOpen, 
    Activity, 
    Zap,
    AlertTriangle,
    CheckCircle2,
    Clock3,
    Home,
    X,
    Bot,
    Sparkles,
    Loader2,
    Users
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";

const Scheduling = () => {
    const [view, setView] = useState('calendar');
    const [isSchedulingLoading, setIsSchedulingLoading] = useState(true);
    const [currentDate, setCurrentDate] = useState(new Date());
    const [isScheduling, setIsScheduling] = useState(false);
    const [formData, setFormData] = useState({ patient_id: '', doctor_id: '', room_id: '', time: '09:00', priority: 'routine' });
    const [isConsulting, setIsConsulting] = useState(false);
    const [data, setData] = useState({ 
        appointments: [], 
        physicians: [], 
        rooms: [], 
        suggestions: [],
        stats: { active_rooms: 0, total_rooms: 0, active_docs: 0, total_docs: 0, appts_today: 0 }
    });

    const getWeekRange = (date) => {
        const start = new Date(date);
        start.setDate(date.getDate() - date.getDay() + (date.getDay() === 0 ? -6 : 1)); // Start on Monday
        const end = new Date(start);
        end.setDate(start.getDate() + 6);
        return { start, end };
    };

    const { start: weekStart, end: weekEnd } = getWeekRange(currentDate);

    const fetchData = async () => {
        try {
            const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';
            const startStr = weekStart.toISOString().split('T')[0];
            const response = await fetch(`${apiBase}/api/admin/schedule?week_start=${startStr}`);
            if (!response.ok) throw new Error(`Agent 02 Pipeline Failure: ${response.status}`);
            const result = await response.json();
            if (result) setData(result);
        } catch (error) {
            console.error("Agent 02 Pipeline Failure:", error);
        } finally {
            setIsSchedulingLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 15000);
        return () => clearInterval(interval);
    }, [currentDate]);

    const handleNextWeek = () => {
        const next = new Date(currentDate);
        next.setDate(currentDate.getDate() + 7);
        setCurrentDate(next);
    };

    const handlePrevWeek = () => {
        const prev = new Date(currentDate);
        prev.setDate(currentDate.getDate() - 7);
        setCurrentDate(prev);
    };

    const handleScheduleSubmit = async (e) => {
        e.preventDefault();
        try {
            setIsSchedulingLoading(true);
            const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';
            await fetch(`${apiBase}/api/admin/schedule/add`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });
            setIsScheduling(false);
            await fetchData();
        } catch (error) {
            console.error("Schedule Indexing Error:", error);
        } finally {
            setIsSchedulingLoading(false);
        }
    };

    const consultAgent02 = async () => {
        setIsConsulting(true);
        // Simulate Agent 02 Optimization logic
        setTimeout(() => {
            // Pick a room and time that are likely free
            const freeRoom = data.rooms.find(r => !data.appointments.some(a => a.room_id === r.id)) || data.rooms[0];
            setFormData({
                ...formData,
                room_id: freeRoom?.id || '',
                time: "10:30",
                priority: "routine"
            });
            setIsConsulting(false);
        }, 1200);
    };

    const applyFleetOptimization = async () => {
        try {
            setIsSchedulingLoading(true);
            const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';
            const response = await fetch(`${apiBase}/api/admin/schedule/block-apply`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });
            if (!response.ok) throw new Error("Optimization Pipeline Breach");
            await fetchData();
            setIsScheduling(false);
        } catch (error) {
            console.error("Optimization Execution Error:", error);
        } finally {
            setIsSchedulingLoading(false);
        }
    };

    const timeSlots = Array.from({ length: 11 }, (_, i) => `${i + 8}:00`);
    const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    const getDayOffset = (dayStr) => {
        const mapping = { 'Mon': 0, 'Tue': 130, 'Wed': 260, 'Thu': 390, 'Fri': 520, 'Sat': 650, 'Sun': 780 };
        return mapping[dayStr] || 0;
    };

    const getTimeOffset = (timeStr) => {
        const hour = parseInt(timeStr.split(':')[0]);
        const min = parseInt(timeStr.split(':')[1]);
        return (hour - 8) * 96 + (min / 60) * 96;
    };

    if (isSchedulingLoading) return (
        <div className="h-[70vh] flex flex-col items-center justify-center gap-6 animate-in fade-in duration-500">
            <Logo className="animate-spin" variant="icon" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-600 animate-pulse">
                Orchestrating Time-Shards...
            </span>
        </div>
    );

    return (
        <div className="max-w-7xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500 relative overflow-hidden bg-white dark:bg-zinc-950">
            <div className="gw-grid-bg opacity-[0.05] dark:opacity-[0.1]" />
            <div className="gw-glow opacity-[0.03] dark:opacity-[0.05]" />
             <div className="gw-grid-bg" />
      <div className="gw-glow" />
            {/* --- Page Header --- */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-7 border-b border-zinc-200 dark:border-zinc-800 relative z-10">
                <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded border border-emerald-500/20 bg-emerald-500/10 flex items-center justify-center text-emerald-500 shadow-xl shadow-emerald-500/10 dark:bg-emerald-500/10 dark:border-emerald-500/20">
                        <Calendar size={24} />
                    </div>
                    <div>
                        <h1 className="text-[22px] font-bold tracking-tight leading-none mb-1.5 text-zinc-900 dark:text-zinc-50 uppercase">
                            Logistical Flow
                        </h1>
                        <p className="font-mono text-[10px] font-bold tracking-[0.1em] text-zinc-400 dark:text-zinc-500 uppercase flex items-center gap-2">
                             Temporal Orchestrator &middot; {data.appointments.length} active sessions
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <div className="flex items-center bg-zinc-50 dark:bg-zinc-900 rounded p-1 border border-zinc-200 dark:border-zinc-800">
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            className={`h-8 px-3 rounded text-[10px] font-bold uppercase tracking-widest ${view === 'calendar' ? 'bg-white dark:bg-zinc-800 shadow-sm text-emerald-500' : 'text-zinc-400'}`}
                            onClick={() => setView('calendar')}
                        >
                            Grid
                        </Button>
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            className={`h-8 px-3 rounded text-[10px] font-bold uppercase tracking-widest ${view === 'list' ? 'bg-white dark:bg-zinc-800 shadow-sm text-emerald-500' : 'text-zinc-400'}`}
                            onClick={() => setView('list')}
                        >
                            Fleet
                        </Button>
                    </div>
                    <Button 
                        onClick={() => setIsScheduling(true)}
                        className="h-10 gap-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-[11px] uppercase tracking-widest rounded shadow-xl shadow-emerald-500/10 border-none transition-colors"
                    >
                        <Plus size={14} /> append session
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-4 gap-8 relative z-10">
                {/* ── Calendar / Fleet Matrix ── */}
                <Card className="xl:col-span-3 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none overflow-hidden flex flex-col min-h-[700px]">
                    <CardHeader className="px-6 py-5 border-b border-zinc-100 dark:border-zinc-900 flex flex-row items-center justify-between bg-zinc-50/50 dark:bg-zinc-900/40">
                         <div className="flex items-center gap-4">
                            <Button variant="ghost" size="icon" onClick={handlePrevWeek} className="h-8 w-8 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/50 rounded">
                                <ChevronLeft size={16} />
                            </Button>
                            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-900 dark:text-zinc-50">
                                {weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} — {weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                            </span>
                            <Button variant="ghost" size="icon" onClick={handleNextWeek} className="h-8 w-8 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/50 rounded">
                                <ChevronRight size={16} />
                            </Button>
                         </div>
                         <div className="flex items-center gap-2">
                            <div className="h-2 w-2 rounded bg-emerald-500 animate-pulse" />
                            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-400">Agent 02 Active</span>
                         </div>
                    </CardHeader>
                    
                    <div className="flex-1 overflow-x-auto overflow-y-hidden custom-scroll-container">
                        <div className="min-w-[900px] h-full flex flex-col">
                            {/* Header Day Row */}
                            <div className="flex border-b border-zinc-100 dark:border-zinc-900">
                                <div className="w-20 border-r border-zinc-100 dark:border-zinc-900 bg-zinc-50/30 dark:bg-zinc-950/30" />
                                {weekDays.map((day) => (
                                    <div key={day} className="flex-1 py-4 text-center font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400 border-r border-zinc-100 dark:border-zinc-900 last:border-r-0">
                                        {day}
                                    </div>
                                ))}
                            </div>

                            {/* Time Slots Matrix */}
                            <div className="flex-1 relative">
                                {timeSlots.map((slot) => (
                                    <div key={slot} className="flex h-24 border-b border-zinc-100/50 dark:border-zinc-900/50 last:border-b-0 group">
                                        <div className="w-20 border-r border-zinc-100 dark:border-zinc-900 flex items-center justify-center font-mono text-[9px] font-bold text-zinc-400 bg-zinc-50/20 dark:bg-zinc-950/20 group-hover:text-emerald-500 transition-colors">
                                            {slot}
                                        </div>
                                        {weekDays.map((day) => (
                                            <div key={`${day}-${slot}`} className="flex-1 border-r border-zinc-100/30 dark:border-zinc-900/10 last:border-r-0 relative group/cell">
                                                <div className="absolute inset-0 bg-emerald-500/0 group-hover/cell:bg-emerald-500/[0.02] transition-colors" />
                                            </div>
                                        ))}
                                    </div>
                                ))}

                                {/* Appointment Shards Overlay */}
                                <div className="absolute inset-0 pointer-events-none left-20">
                                    <div className="relative w-full h-full">
                                        {data.appointments.map((appt) => {
                                            const day = new Date(appt.scheduled_at).toLocaleDateString('en-US', { weekday: 'short' });
                                            const time = new Date(appt.scheduled_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
                                            const left = getDayOffset(day);
                                            const top = getTimeOffset(time);
                                            
                                            return (
                                                <div 
                                                    key={appt.id} 
                                                    className="absolute p-2 pointer-events-auto"
                                                    style={{ 
                                                        left: `${left}px`, 
                                                        top: `${top}px`, 
                                                        width: '128px', 
                                                        height: '90px' 
                                                    }}
                                                >
                                                    <div className={`h-full w-full rounded border p-2 flex flex-col justify-between shadow-sm transition-all hover:scale-[1.02] hover:shadow-md cursor-pointer ${
                                                        appt.priority === 'emergency' ? 'bg-red-500/5 border-red-500/20 dark:bg-red-500/10' : 
                                                        appt.priority === 'urgent' ? 'bg-amber-500/5 border-amber-500/20 dark:bg-amber-500/10' : 
                                                        'bg-emerald-500/5 border-emerald-500/20 dark:bg-emerald-500/10'
                                                    }`}>
                                                        <div>
                                                            <p className="font-mono text-[8px] font-bold uppercase tracking-tighter text-zinc-400 mb-1">
                                                                {appt.id}
                                                            </p>
                                                            <p className="text-[10px] font-bold text-zinc-900 dark:text-zinc-50 truncate">
                                                                {appt.patient_name}
                                                            </p>
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <Badge variant="outline" className="text-[7px] px-1 h-3.5 border-zinc-200 dark:border-zinc-800 font-bold uppercase rounded">{appt.room_name}</Badge>
                                                            <div className={`h-1.5 w-1.5 rounded ${
                                                                appt.priority === 'emergency' ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]' : 
                                                                appt.priority === 'urgent' ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]' : 
                                                                'bg-emerald-500'}`} 
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </Card>

                {/* ── Sidebar Intelligence & Metrics ── */}
                <div className="space-y-6 flex flex-col">
                    <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50/[0.03] shadow-none overflow-hidden flex flex-col">
                        <CardHeader className="px-6 py-5 border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/40">
                             <CardTitle className="text-[11px] font-bold uppercase tracking-widest text-emerald-500 flex items-center gap-2.5">
                                <Zap size={14} className="animate-pulse" /> Agent 02 Suggestions
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-5 space-y-4">
                            {data.suggestions.length > 0 ? data.suggestions.map((s, i) => (
                                <div key={i} className={`p-4 rounded border ${s.type === 'bottleneck' ? 'border-red-500/10 border-l-4 border-l-red-500' : 'border-emerald-500/10 border-l-4 border-l-emerald-500'} bg-white dark:bg-zinc-950 flex flex-col gap-3 group transition-all`}>
                                    <div className={`flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest ${s.type === 'bottleneck' ? 'text-red-500' : 'text-emerald-500'}`}>
                                        <Activity size={12} /> {s.type === 'bottleneck' ? 'Bottleneck Detected' : 'Optimization Ready'}
                                    </div>
                                    <p className="text-[12px] font-medium text-zinc-600 dark:text-zinc-400 leading-snug italic">
                                        "{s.text}"
                                    </p>
                                    <Button 
                                        size="sm" 
                                        onClick={applyFleetOptimization}
                                        className={`h-8 rounded w-full font-mono text-[9px] font-bold uppercase tracking-widest ${s.type === 'bottleneck' ? 'bg-red-500/5 text-red-500 hover:bg-red-500' : 'bg-emerald-500/5 text-emerald-500 hover:bg-emerald-500'} hover:text-white transition-all border border-zinc-100/10`}
                                    >
                                        {s.action}
                                    </Button>
                                </div>
                            )) : (
                                <div className="p-10 text-center font-mono text-[9px] text-zinc-400 uppercase tracking-widest italic border border-dashed rounded border-zinc-200 dark:border-zinc-800">
                                    Awaiting Calibration...
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 shadow-none flex flex-col gap-6">
                        <div className="space-y-6">
                            <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400 flex items-center gap-2.5 border-b border-zinc-100 dark:border-zinc-900 pb-3">
                                <Home size={13} className="text-emerald-500" /> Institutional Load
                            </h4>
                            {[
                                { label: 'Consult Rooms', val: data.stats.active_rooms, total: data.stats.total_rooms, color: 'emerald', icon: <DoorOpen size={13} /> },
                                { label: 'Active Physicians', val: data.stats.active_docs, total: data.stats.total_docs, color: 'emerald', icon: <Stethoscope size={13} /> },
                                { label: 'Allocation Load', val: data.appointments.length, total: 20, color: 'amber', icon: <Activity size={13} /> },
                            ].map((item, i) => (
                                <div key={i} className="space-y-2.5">
                                    <div className="flex justify-between items-center font-mono text-[9px] font-bold uppercase tracking-widest">
                                        <span className="flex items-center gap-2 text-zinc-400">{item.icon} {item.label}</span>
                                        <span className="text-zinc-900 dark:text-zinc-50">{item.val}/{item.total}</span>
                                    </div>
                                    <div className="h-1 w-full bg-zinc-100 dark:bg-zinc-800 rounded overflow-hidden shadow-inner">
                                        <div className={`h-full rounded transition-all duration-1000 ${
                                            (item.val / (item.total || 1)) > 0.8 ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.3)]' : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.3)]'
                                        }`} style={{ width: `${(item.val / (item.total || 1)) * 100}%` }} />
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="pt-4 mt-auto border-t border-zinc-100 dark:border-zinc-900">
                             <div className="flex items-center justify-between text-zinc-400">
                                <span className="font-mono text-[9px] font-bold uppercase tracking-widest">Temporal Density</span>
                                <span className="text-[14px] font-bold text-zinc-900 dark:text-zinc-50">84%</span>
                             </div>
                        </div>
                    </Card>
                </div>
            </div>

            {/* --- Scheduling Dialog (Agent 02 Optimized) --- */}
            <Dialog open={isScheduling} onOpenChange={setIsScheduling}>
                <DialogContent className="sm:max-w-[500px] border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-0 overflow-hidden shadow-2xl rounded">
                    <DialogHeader className="p-8 border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/20">
                        <DialogTitle className="text-emerald-500 flex items-center gap-3 uppercase font-bold tracking-widest text-xs">
                             <Calendar size={18} /> Provision New Session
                        </DialogTitle>
                        <DialogDescription className="text-zinc-500 font-mono text-[10px] uppercase tracking-wider mt-2">
                             Temporal resource allocation via Agent 02 Pipeline
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleScheduleSubmit}>
                        <div className="p-8 space-y-6">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">Patient MRN</label>
                                    <Input 
                                        className="bg-white dark:bg-zinc-900/50 border-zinc-200 dark:border-zinc-800 text-sm h-11 rounded"
                                        placeholder="e.g. PAT-001"
                                        required
                                        value={formData.patient_id}
                                        onChange={(e) => setFormData({ ...formData, patient_id: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">Assign Staff</label>
                                    <Select value={formData.doctor_id} onValueChange={(v) => setFormData({ ...formData, doctor_id: v })}>
                                        <SelectTrigger className="bg-white dark:bg-zinc-900/50 border-zinc-200 dark:border-zinc-800 text-sm h-11 rounded">
                                            <SelectValue placeholder="Select Physician" />
                                        </SelectTrigger>
                                        <SelectContent className="bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 rounded">
                                            {data.physicians.map(p => (
                                                <SelectItem key={p.id} value={p.id} className="text-xs font-medium focus:bg-emerald-500/10 focus:text-emerald-500">
                                                    <div className="flex flex-col items-start translate-x-2">
                                                        <span>{p.name}</span>
                                                        <span className="text-[9px] text-zinc-400 uppercase tracking-tighter">{p.specialty}</span>
                                                    </div>
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">Resource Node</label>
                                    <Select value={formData.room_id} onValueChange={(v) => setFormData({ ...formData, room_id: v })}>
                                        <SelectTrigger className="bg-white dark:bg-zinc-900/50 border-zinc-200 dark:border-zinc-800 text-sm h-11 rounded">
                                            <SelectValue placeholder="Select Room" />
                                        </SelectTrigger>
                                        <SelectContent className="bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 rounded">
                                            {data.rooms.map(r => (
                                                <SelectItem key={r.id} value={r.id} className="text-xs font-medium focus:bg-emerald-500/10 focus:text-emerald-500">
                                                    {r.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">Temporal Slot</label>
                                    <Input 
                                        type="time"
                                        className="bg-white dark:bg-zinc-900/50 border-zinc-200 dark:border-zinc-800 text-sm h-11 rounded"
                                        value={formData.time}
                                        onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">Priority Tier</label>
                                <div className="flex gap-2">
                                    {['routine', 'urgent', 'emergency'].map(p => (
                                        <button
                                            key={p}
                                            type="button"
                                            onClick={() => setFormData({ ...formData, priority: p })}
                                            className={`flex-1 h-10 rounded font-mono text-[9px] font-bold uppercase tracking-widest border transition-all ${
                                                formData.priority === p 
                                                ? 'bg-emerald-500/10 border-emerald-500 text-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.1)]' 
                                                : 'bg-zinc-100/40 dark:bg-zinc-900/40 border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:border-zinc-300 dark:hover:border-zinc-700'
                                            }`}
                                        >
                                            {p}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            
                            <Button 
                                type="button"
                                variant="outline" 
                                className="w-full h-11 border-emerald-500/20 bg-emerald-500/5 text-emerald-500 font-bold uppercase tracking-widest text-[10px] gap-3 rounded dark:bg-emerald-500/5 dark:border-emerald-500/20"
                                onClick={consultAgent02}
                                disabled={isConsulting}
                            >
                                {isConsulting ? <Loader2 className="animate-spin" size={14} /> : <Zap size={14} />}
                                {isConsulting ? "Agent 02 Analyzing..." : "Optimize with Agent 02 Intelligence"}
                            </Button>
                        </div>
                        <DialogFooter className="p-8 pt-0 flex flex-col sm:flex-row gap-3">
                             <Button type="button" variant="ghost" className="h-11 uppercase font-bold text-[10px] tracking-widest text-zinc-500" onClick={() => setIsScheduling(false)}>Abort</Button>
                             <Button 
                                type="submit"
                                className="h-11 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 px-8 uppercase font-bold text-[10px] tracking-widest"
                            >
                                Confirm Uplink
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* --- System Footer --- */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-zinc-100 dark:border-zinc-800 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-300 dark:text-zinc-700">
                <div className="flex items-center gap-3">
                    <Zap className="text-emerald-500" size={12} />
                    <span>Pipeline: Agent 02 Optimal</span>
                </div>
                <div className="flex items-center gap-2 text-emerald-500/60 font-black italic">
                     <Clock3 size={12} /> MediAgents Scheduling Core v1.1
                </div>
                <span>Cluster: Node-04</span>
            </div>
        </div>
    );
};

export default Scheduling;
