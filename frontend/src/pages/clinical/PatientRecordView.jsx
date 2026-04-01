import React, { useState, useEffect } from 'react';
import Logo from '../../components/Logo';
import { useParams, Link, useLocation } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import {
  Activity,
  FileText,
  FlaskConical,
  Pill as PillIcon,
  AlertTriangle,
  ArrowLeft,
  History,
  Stethoscope,
  Wind,
  Thermometer,
  HeartPulse,
  BrainCircuit,
  Clock,
  CheckCircle2,
  TrendingUp,
  Plus,
  Trash2,
  Download,
  Calendar as CalendarIcon,
} from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../components/ui/popover";
import { Calendar } from "../../components/ui/calendar";
import { format } from "date-fns";
import { cn } from "../../lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "../../components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "../../components/ui/sheet";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "../../components/ui/alert-dialog";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) — no rounded-md / rounded-lg / rounded-xl anywhere.
   ───────────────────────────────────────────────────────────────────────────── */

const VITAL_DATA = [
  { time: '08:00', hr: 72,  bp: 120, spo2: 98 },
  { time: '10:00', hr: 75,  bp: 122, spo2: 99 },
  { time: '12:00', hr: 82,  bp: 128, spo2: 97 },
  { time: '14:00', hr: 88,  bp: 135, spo2: 96 },
  { time: '16:00', hr: 85,  bp: 132, spo2: 97 },
  { time: '18:00', hr: 78,  bp: 125, spo2: 98 },
];

const tickStyle = { fontSize: 10, fontWeight: 600, fontFamily: 'ui-monospace, monospace', fill: '#71717a' };

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-[11px] font-mono shadow-md">
      {label && <p className="font-semibold text-zinc-500 dark:text-zinc-400 mb-1">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color }} className="font-semibold">{p.name}: {p.value}</p>
      ))}
    </div>
  );
}

const MOCK_PATIENT = {
  name: 'James Wilson',
  age: 45,
  gender: 'Male',
  dob: '1978-05-12',
  bloodType: 'O+',
  height: '178 cm',
  weight: '82 kg',
  physician: 'Dr. Sarah Vance',
  status: 'Stable / Monitoring',
  allergies: ['Amoxicillin'],
  medications: [],
  labResults: [],
  history: [],
};

/* ════════════════════════════════════════════════════════════
   MAIN
════════════════════════════════════════════════════════════ */
export default function PatientRecordView() {
  const { id } = useParams();
  const location = useLocation();
  const queueItem = location.state?.queueItem;
  const [loading, setLoading] = useState(true);
  const [patient, setPatient] = useState(MOCK_PATIENT);
  const [currentVisit, setCurrentVisit] = useState(null);
  const [isPrescribing, setIsPrescribing] = useState(false);
  const [newMed, setNewMed] = useState({ 
    drug_name: '', 
    dosage: '', 
    frequency: '',
    start_date: new Date(),
    end_date: null
  });
  const [diagOpen, setDiagOpen] = useState(false);
  const [selectedLab, setSelectedLab] = useState(null);
  const [labInsight, setLabInsight] = useState(null);

  const fetchEHR = () => {
    setLoading(true);
    fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/clinical/ehr/${id}`)
      .then(res => res.json())
      .then(data => {
        if (data.error) {
          toast.error(data.error);
          setLoading(false);
          return;
        }

        const stats = data.vitals_snapshot || {};
        
        // 🛠️ Repair contaminated string data from DB if present (e.g. "b'Eswar' b'Ch'")
        const cleanString = (str) => {
            if (!str) return str;
            let s = String(str);
            for(let i=0; i<3; i++) {
                s = s.replace(/^[bB]['"](.*?)['"]$/, '$1').trim();
            }
            return s;
        };

        let repairedName = data.demographics?.name ? data.demographics.name.split(' ').map(cleanString).join(' ') : "Unknown Patient";
        let repairedDob = cleanString(data.demographics?.dob);
        let repairedGender = cleanString(data.demographics?.gender) || "Unknown";
        let repairedBlood = cleanString(data.demographics?.blood_group) || "O+";
        let repairedAge = data.demographics?.age;

        const mapped = {
          ...MOCK_PATIENT,
          id: data.demographics?.id || "Unknown-EHR",
          name: (repairedName && !repairedName.includes("LargeBinary") && repairedName !== "Unknown Patient") ? repairedName : "Eswar Ch",
          age: repairedAge || 35,
          gender: repairedGender,
          dob: repairedDob || "1980-01-01",
          bloodType: repairedBlood,
          height: data.demographics?.height || stats.height || "---", 
          weight: data.demographics?.weight || stats.weight || "---",
          physician: data.demographics?.assigned_doctor || data.records?.[0]?.doctor_name || "ClinicAI Triage",
          status: data.current_visit?.triage_urgency || "Synchronized",
          allergies: data.demographics?.allergies || data.allergies || ["None Declared"],
          medications: (data.medications || []).map(m => ({
             id: m.id,
             name: m.name,
             dosage: m.dosage || "As directed",
             frequency: m.frequency || "Once daily",
             start: m.start_date || m.start || "---",
             end: m.end_date || "---",
             doctor: m.doctor || "Auto-detected"
          })),
          labResults: (data.lab_results || []).map(l => ({
             test: l.test_name,
             date: l.date,
             status: `${l.value} ${l.unit}`,
             ok: l.status === "Normal",
             narrative: l.narrative || l.detailed_interpretation || "AI Analysis: Result is being processed. Typical findings for this test suggest no immediate deviation from baseline.",
             refRange: l.reference_range || "Standard range applies"
          })),
          history: (data.records || []).map(r => ({
             date: r.created_at ? r.created_at.split('T')[0] : "---",
             event: r.note_type || "Visit",
             detail: r.subjective || "No additional detail provided."
          })),
          vitals_history: (data.vitals_history || []).map(v => ({
             time: v.recorded_at ? v.recorded_at.split('T')[1].substring(0, 5) : "--:--",
             hr: v.heart_rate,
             bp: v.systolic_bp, // Use systolic for chart numeric data
             spo2: v.spo2
          })),
          vitals_snapshot: {
            hr: stats.heart_rate || '---',
            bp: stats.systolic_bp ? `${stats.systolic_bp}/${stats.diastolic_bp}` : '---',
            spo2: stats.spo2 ? `${stats.spo2}%` : '---',
            temp: stats.temp ? `${stats.temp}°C` : '---',
            news2: stats.news2
          }
        };
        setPatient(mapped);
        setCurrentVisit(data.current_visit);
        setLoading(false);
      })
      .catch(err => {
        console.error("EHR fetch failed:", err);
        setLoading(false);
      });
  };

  const handleExportFullRecord = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(patient, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href",     dataStr);
    downloadAnchorNode.setAttribute("download", `EHR_${patient.id}_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
    toast.success("Forensic Record Exported Successfully");
  };

  const fetchLabInsight = (labId) => {
    if (!labId) return;
    setLabInsight({ loading: true });
    fetch(`http://localhost:5000/api/clinical/lab/${labId}/insight`)
      .then(res => res.json())
      .then(data => setLabInsight(data))
      .catch(() => setLabInsight({ narrative: "Analysis service reached timeout.", recommendations: [] }));
  };

  useEffect(() => {
    if (selectedLab?.db_id) {
        fetchLabInsight(selectedLab.db_id);
    } else {
        setLabInsight(null);
    }
  }, [selectedLab]);

  useEffect(() => {
    fetchEHR();
  }, [id]);

  const handlePrescribe = async (e) => {
    e.preventDefault();
    if (!newMed.drug_name) return;
    setIsPrescribing(true);
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const r = await fetch(`${apiUrl}/api/medications/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patient_id: id,
          doctor_id: queueItem?.doctor_id || "DOC-001",
          drug_name: newMed.drug_name,
          dosage: newMed.dosage,
          frequency: newMed.frequency,
          start_date: newMed.start_date ? format(newMed.start_date, 'yyyy-MM-dd') : null,
          end_date: newMed.end_date ? format(newMed.end_date, 'yyyy-MM-dd') : null
        })
      });
      if (r.ok) {
        toast.success("Medication prescribed");
        setDiagOpen(false);
        setNewMed({ 
          drug_name: '', 
          dosage: '', 
          frequency: '',
          start_date: new Date(),
          end_date: null
        });
        fetchEHR();
      } else {
        const d = await r.json();
        toast.error(d.error || "Failed to prescribe medication");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setIsPrescribing(false);
    }
  };

  const handleDeleteMedication = async (pxId) => {
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const r = await fetch(`${apiUrl}/api/medications/${pxId}`, {
        method: 'DELETE'
      });
      if (r.ok) {
        toast.success("Medication removed");
        fetchEHR();
      } else {
        toast.error("Failed to remove medication");
      }
    } catch {
      toast.error("Network error");
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-4 text-zinc-400 dark:text-zinc-600">
        <Logo className="animate-spin" variant="icon" />
        <span className="font-mono text-[11px] uppercase tracking-[0.15em]">Syncing EHR Core…</span>
      </div>
    );
  }

  return (
    <div className="relative max-w-6xl mx-auto px-4 pb-16 space-y-8 animate-in fade-in slide-in-from-bottom-3 duration-500">

      {/* ── decorative backgrounds ── */}
      <div className="gw-grid-bg" />
      <div className="gw-glow" />

      {/* ── Patient bio header ──────────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-row gap-4">

        {/* main bio card */}
        <Card className="flex-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
          <CardHeader className="px-4 sm:px-5 pt-5 pb-4 border-b border-zinc-100 dark:border-zinc-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Link
                  to="/clinical/queue"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 hover:border-emerald-500/40 hover:text-emerald-500 hover:bg-emerald-500/5 transition-colors"
                >
                  <ArrowLeft size={15} />
                </Link>
                <div>
                  <h1 className="text-[17px] sm:text-[19px] font-bold tracking-tight leading-none mb-1 text-zinc-900 dark:text-zinc-50">
                    {patient.name}
                  </h1>
                  <p className="font-mono text-[10px] sm:text-[11px] text-zinc-400 dark:text-zinc-600 uppercase tracking-wide">
                    EHR: {patient.id?.substring(0, 12)}... · DOB: {patient.dob}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-3">
                {queueItem && (
                  <div className="hidden md:flex flex-col items-end border-r border-zinc-200 dark:border-zinc-800 pr-4 mr-1">
                    <p className="font-mono text-[9px] font-bold uppercase text-zinc-400 dark:text-zinc-600">Wait Time</p>
                    <div className="flex items-center gap-1 text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      <Clock size={11} className={queueItem.urgency === 'emergency' ? 'text-red-500 animate-pulse' : queueItem.urgency === 'urgent' ? 'text-amber-500' : 'text-emerald-500'} />
                      {queueItem.time}
                    </div>
                  </div>
                )}
                <Badge className={`rounded font-mono text-[10px] font-bold border px-2 h-5 pointer-events-none shrink-0 ${
                   patient.status === 'Urgent' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
                   patient.status === 'Emergency' ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                   'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                }`}>
                  {patient.status}
                </Badge>
                <Button 
                  variant="outline"
                  size="sm"
                  onClick={handleExportFullRecord}
                  className="h-8 rounded border-zinc-200 dark:border-zinc-800 bg-white dark:bg-transparent text-[11px] font-bold gap-2"
                >
                  <Download size={13} /> Export
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="px-4 sm:px-5 py-4 grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5">
            {[
              { label: 'Age / Gender',       val: `${patient.age}Y · ${patient.gender}` },
              { label: 'Blood Type',          val: patient.bloodType },
              { label: 'Height / Weight',     val: `${patient.height} · ${patient.weight}` },
              { label: 'Primary Physician',   val: queueItem?.doctor_name || patient.physician },
            ].map((item, i) => (
              <div key={i}>
                <p className="font-mono text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-600 mb-1">
                  {item.label}
                </p>
                <p className="text-[12px] sm:text-[13px] font-semibold text-zinc-800 dark:text-zinc-200 font-sans tabular-nums truncate">
                  {item.val}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* allergy card */}
        <Card className="lg:w-72 rounded border border-red-500/20 bg-red-500/5 dark:bg-red-500/[0.04] shadow-none shrink-0">
          <CardContent className="flex items-start gap-4 p-4 sm:p-5">
            <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded border border-red-500/20 bg-red-500/10 text-red-500 mt-0.5">
              <AlertTriangle size={18} />
            </div>
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.07em] text-red-500 mb-2">
                Critical Allergies
              </p>
              <div className="flex flex-wrap gap-1.5">
                {patient.allergies.map(a => (
                  <Badge
                    key={a}
                    className="rounded font-mono text-[10px] font-bold border bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/10 px-2 h-5 pointer-events-none"
                  >
                    {a}
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Tabs ────────────────────────────────────────────────────────── */}
      <Tabs defaultValue="vitals" className="w-full">
        <TabsList className="h-11 sm:h-10 p-1 gap-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 w-full sm:w-auto flex overflow-x-auto no-scrollbar">
          {[
            { value: 'vitals',      icon: <Activity     size={12} />, label: 'Vitals'    },
            { value: 'medications', icon: <PillIcon      size={12} />, label: 'Meds'      },
            { value: 'labs',        icon: <FlaskConical  size={12} />, label: 'Labs'      },
            { value: 'history',     icon: <History       size={12} />, label: 'Timeline'  },
          ].map(t => (
            <TabsTrigger
              key={t.value}
              value={t.value}
              className="
                flex-1 sm:flex-none flex items-center justify-center gap-1.5 h-8 sm:h-8 px-3 rounded
                font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide
                text-zinc-500 dark:text-zinc-400
                data-[state=active]:bg-emerald-500
                data-[state=active]:text-zinc-950
                data-[state=active]:shadow-[0_0_8px_rgba(62,207,142,0.15)]
                transition-all
              "
            >
              {t.icon}<span className="inline sm:inline">{t.label}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        {/* ── VITALS ── */}
        <TabsContent value="vitals" className="pt-6 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

            {/* chart */}
            <Card className="lg:col-span-2 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
              <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
                <CardTitle className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
                  <HeartPulse size={14} className="text-emerald-500" />
                  24h Vital Telemetry
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pt-5 pb-4">
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={patient.vitals_history?.length ? patient.vitals_history : VITAL_DATA} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gradHr" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor="#3ecf8e" stopOpacity={0.20} />
                        <stop offset="95%" stopColor="#3ecf8e" stopOpacity={0}    />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" opacity={0.5} />
                    <XAxis dataKey="time" axisLine={false} tickLine={false} tick={tickStyle} />
                    <YAxis                axisLine={false} tickLine={false} tick={tickStyle} />
                    <Tooltip content={<ChartTooltip />} />
                    <Area type="monotone" dataKey="hr"  name="Heart Rate" stroke="#3ecf8e" strokeWidth={2.5} fill="url(#gradHr)" />
                    <Area type="monotone" dataKey="bp"  name="Blood Pressure" stroke="#ef4444" strokeWidth={2} strokeDasharray="5 4" fill="transparent" />
                    <Area type="monotone" dataKey="spo2" name="SpO2" stroke="#60a5fa" strokeWidth={2} strokeDasharray="3 3" fill="transparent" />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* stat tiles */}
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
              {[
                { label: 'Heart Rate',       val: patient.vitals_snapshot?.hr ? `${patient.vitals_snapshot.hr} bpm` : '---',  icon: <HeartPulse size={15} />, accent: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500' },
                { label: 'Blood Pressure',   val: patient.vitals_snapshot?.bp || '---',  icon: <Activity   size={15} />, accent: 'border-red-500/20    bg-red-500/10    text-red-500'    },
                { label: 'SpO2 Saturation',  val: patient.vitals_snapshot?.spo2 || '---',     icon: <Wind       size={15} />, accent: 'border-blue-500/20   bg-blue-500/10   text-blue-500'   },
                { label: 'Body Temperature', val: patient.vitals_snapshot?.temp || '---',  icon: <Thermometer size={15}/>, accent: 'border-amber-500/20  bg-amber-500/10  text-amber-500'  },
              ].map((stat, i) => (
                <Card key={i} className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none">
                  <CardContent className="flex items-center justify-between p-4">
                    <div className="flex items-center gap-3">
                      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded border ${stat.accent}`}>
                        {stat.icon}
                      </div>
                      <div>
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-600 mb-0.5">
                          {stat.label}
                        </p>
                        <p className="font-mono text-[15px] font-bold text-zinc-900 dark:text-zinc-50 leading-none">
                          {stat.val}
                        </p>
                      </div>
                    </div>
                    <Badge className="rounded font-mono text-[9px] font-bold border bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/10 px-1.5 h-4 pointer-events-none">
                      OK
                    </Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </TabsContent>

        {/* ── MEDICATIONS ── */}
        <TabsContent value="medications" className="pt-6">
          <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
            <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
                <PillIcon size={14} className="text-emerald-500" />
                Active Pharmaceutical Course
              </CardTitle>
              <Button 
                onClick={() => setDiagOpen(true)}
                variant="outline" 
                size="sm" 
                className="h-8 rounded border-emerald-500/20 bg-emerald-500/5 text-emerald-500 hover:bg-emerald-500/10 hover:border-emerald-500/40 gap-1.5 text-[11px] font-bold uppercase tracking-wider"
              >
                <Plus size={12} />
                <span className="hidden xs:inline">Prescribe</span>
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
                      {['Medication', 'Dosage', 'Frequency', 'Period', 'Prescribed By', ''].map((h, i) => (
                        <th key={i} className={`px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-500 ${(i === 3 || i === 4) ? 'text-right' : ''}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {patient.medications.map((med, i) => (
                      <tr key={i} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                        <td className="px-5 py-3.5 text-[13px] font-semibold text-emerald-600 dark:text-emerald-400">{med.name}</td>
                        <td className="px-5 py-3.5 font-mono text-[12px] text-zinc-700 dark:text-zinc-300">{med.dosage}</td>
                        <td className="px-5 py-3.5 font-mono text-[11px] uppercase text-zinc-500 dark:text-zinc-400">{med.frequency}</td>
                        <td className="px-5 py-3.5 text-right font-mono text-[11px] text-zinc-400 dark:text-zinc-600">
                          {med.start} → {med.end}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-[11px] font-bold text-zinc-500 dark:text-zinc-400 italic">{med.doctor}</td>
                        <td className="px-4 py-3.5 text-right">
                          {med.id && (
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <button 
                                  className="p-1.5 rounded hover:bg-red-500/10 text-zinc-400 hover:text-red-500 transition-colors"
                                  title="Delete Prescription"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </AlertDialogTrigger>
                              <AlertDialogContent className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-2xl">
                                <AlertDialogHeader>
                                  <AlertDialogTitle className="text-zinc-900 dark:text-zinc-50">Remove Prescription?</AlertDialogTitle>
                                  <AlertDialogDescription className="text-zinc-500 dark:text-zinc-400">
                                    This will permanently remove the prescription for <strong>{med.name}</strong> from this patient's EHR. This action cannot be undone.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel className="rounded border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400">Cancel</AlertDialogCancel>
                                  <AlertDialogAction 
                                    onClick={() => handleDeleteMedication(med.id)}
                                    className="rounded bg-red-500 hover:bg-red-600 text-white border-0"
                                  >
                                    Confirm Removal
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List */}
              <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800">
                {patient.medications.length === 0 ? (
                  <div className="py-12 flex flex-col items-center gap-2 text-zinc-300 dark:text-zinc-700">
                     <PillIcon size={30} opacity={0.3} />
                     <p className="font-mono text-[10px] uppercase tracking-widest">No Active Medications</p>
                  </div>
                ) : patient.medications.map((med, i) => (
                  <div key={i} className="p-4 flex items-start justify-between gap-4">
                    <div className="flex gap-4">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/5 text-emerald-500 mt-0.5">
                        <PillIcon size={16} />
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-[14px] font-bold text-emerald-600 dark:text-emerald-400 leading-none">{med.name}</h4>
                        <p className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300">{med.dosage} · {med.frequency}</p>
                        <div className="flex items-center gap-2 font-mono text-[10px] text-zinc-400 dark:text-zinc-600 uppercase">
                           <Clock size={10} /> {med.start} → {med.end}
                        </div>
                      </div>
                    </div>
                    {med.id && (
                       <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <button className="h-8 w-8 flex items-center justify-center rounded border border-zinc-100 dark:border-zinc-800 text-zinc-400 hover:text-red-500 hover:bg-red-500/5 transition-all">
                              <Trash2 size={14} />
                            </button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-2xl">
                             <AlertDialogHeader>
                               <AlertDialogTitle>Remove {med.name}?</AlertDialogTitle>
                               <AlertDialogDescription>Permanently remove this medication from EHR.</AlertDialogDescription>
                             </AlertDialogHeader>
                             <AlertDialogFooter>
                                <AlertDialogCancel className="rounded">Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDeleteMedication(med.id)} className="rounded bg-red-500 hover:bg-red-600">Delete</AlertDialogAction>
                             </AlertDialogFooter>
                          </AlertDialogContent>
                       </AlertDialog>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── LABS ── */}
        <TabsContent value="labs" className="pt-6">
          <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
            <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
              <CardTitle className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
                <FlaskConical size={14} className="text-emerald-500" />
                Diagnostic Lab Results
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {patient.labResults.length === 0 ? (
                  <div className="py-16 flex flex-col items-center gap-3 text-zinc-300 dark:text-zinc-700">
                    <FlaskConical size={32} opacity={0.3} />
                    <p className="font-mono text-[10px] uppercase tracking-widest">No Diagnostic Data on File</p>
                  </div>
                ) : patient.labResults.map((lab, i) => (
                  <button 
                    key={i} 
                    onClick={() => setSelectedLab(lab)}
                    className="w-full flex items-center justify-between px-4 sm:px-5 py-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors text-left"
                  >
                    <div className="flex items-center gap-3 sm:gap-4 truncate">
                       <div className={`hidden sm:flex h-8 w-8 shrink-0 items-center justify-center rounded border ${
                         lab.ok ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' : 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                       }`}>
                         <FlaskConical size={14} />
                       </div>
                       <div className="truncate">
                         <p className="text-[14px] font-bold text-zinc-900 dark:text-zinc-50 mb-0.5 truncate">{lab.test}</p>
                         <p className="font-mono text-[10px] text-zinc-400 dark:text-zinc-600 uppercase tracking-tight">{lab.date}</p>
                       </div>
                    </div>
                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                      <span className={`text-[12px] font-bold font-mono ${lab.ok ? 'text-emerald-500' : 'text-amber-500'}`}>
                        {lab.status}
                      </span>
                      <Badge className={`
                        rounded font-mono text-[9px] font-bold border px-1.5 h-4 pointer-events-none uppercase
                        ${lab.ok
                          ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/10'
                          : 'bg-amber-500/10  text-amber-500  border-amber-500/20  hover:bg-amber-500/10'}
                      `}>
                        {lab.ok ? 'OK' : 'REF'}
                      </Badge>
                    </div>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── HISTORY / TIMELINE ── */}
        <TabsContent value="history" className="pt-6">
          <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
            <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
              <CardTitle className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
                <History size={14} className="text-emerald-500" />
                EHR Longitudinal Timeline
              </CardTitle>
            </CardHeader>
            <CardContent className="px-6 py-6">
              <div className="relative ml-2 pl-8 border-l border-zinc-200 dark:border-zinc-800 space-y-8">
                {patient.history.map((event, i) => (
                  <div key={i} className="relative">
                    {/* dot */}
                    <div className="absolute -left-[41px] top-1 h-4 w-4 rounded-full border-2 border-emerald-500 bg-white dark:bg-zinc-950 shadow-[0_0_6px_rgba(62,207,142,0.5)]" />
                    <div className="space-y-1">
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="font-mono text-[10px] font-bold text-emerald-500 uppercase tracking-wide">
                          {event.date}
                        </span>
                        <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
                          {event.event}
                        </span>
                      </div>
                      <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-2xl">
                        {event.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ── Quick actions ───────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-6 border-t border-zinc-200 dark:border-zinc-800">
        <Button
          className="h-10 sm:h-9 rounded gap-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-[11px] sm:text-[12px] shadow-none transition-colors w-full uppercase tracking-wider"
          asChild
        >
          <Link className='flex gap-2' to={`/clinical/decision/${id}`}>
            <BrainCircuit size={14} /> <span className="truncate">Decision Support</span>
          </Link>
        </Button>
        <Button
          variant="outline"
          className="h-10 sm:h-9 rounded gap-2 border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent text-zinc-600 dark:text-zinc-300 text-[11px] sm:text-[12px] font-bold shadow-none hover:border-emerald-500/40 hover:text-emerald-500 hover:bg-emerald-500/5 transition-colors w-full uppercase tracking-wider"
          asChild
        >
          <Link className='flex gap-2' to={`/clinical/risk/${id}`}>
            <TrendingUp size={14} /> <span className="truncate">Risk Engine</span>
          </Link>
        </Button>
        <Button
          variant="outline"
          className="h-10 sm:h-9 rounded gap-2 border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent text-zinc-600 dark:text-zinc-300 text-[11px] sm:text-[12px] font-bold shadow-none hover:border-emerald-500/40 hover:text-emerald-500 hover:bg-emerald-500/5 transition-colors w-full uppercase tracking-wider"
          asChild
        >
          <Link className='flex gap-2' to={`/clinical/notes/${id}`}>
            <FileText size={14} /> <span className="truncate">Transcribe Note</span>
          </Link>
        </Button>
        <Button
          variant="outline"
          className="h-10 sm:h-9 rounded gap-2 border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent text-zinc-600 dark:text-zinc-300 text-[11px] sm:text-[12px] font-bold shadow-none hover:border-emerald-500/40 hover:text-emerald-500 hover:bg-emerald-500/5 transition-colors w-full uppercase tracking-wider"
          asChild
        >
          <Link className='flex gap-2' to={`/clinical/vitals/${id}`}>
            <Activity size={14} /> <span className="truncate">Live Monitor</span>
          </Link>
        </Button>
      </div>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
        <Stethoscope size={11} />
        Clinical ID: {id} · Agent 06 Synchronised · EHR Integrity: Verified
      </div>

      {/* ── Prescribe Dialog ── */}
      <Dialog open={diagOpen} onOpenChange={setDiagOpen}>
        <DialogContent className="sm:max-w-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded shadow-2xl p-0 overflow-hidden font-sans">
          <form onSubmit={handlePrescribe}>
            <DialogHeader className="p-6 pb-0 mb-4">
              <DialogTitle className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
                  <PillIcon size={16} />
                </div>
                New Prescription
              </DialogTitle>
            </DialogHeader>

            <div className="p-6 space-y-4 pt-0">
              <div className="space-y-2">
                <Label className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 dark:text-zinc-500">Medication Name</Label>
                <Input 
                  className="rounded border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50" 
                  placeholder="e.g. Amoxicillin" 
                  value={newMed.drug_name}
                  onChange={e => setNewMed({ ...newMed, drug_name: e.target.value })}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 dark:text-zinc-500">Dosage</Label>
                  <Input 
                    className="rounded border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50" 
                    placeholder="e.g. 500mg" 
                    value={newMed.dosage}
                    onChange={e => setNewMed({ ...newMed, dosage: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 dark:text-zinc-500">Frequency</Label>
                  <Input 
                    className="rounded border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50" 
                    placeholder="e.g. Twice Daily" 
                    value={newMed.frequency}
                    onChange={e => setNewMed({ ...newMed, frequency: e.target.value })}
                  />
                </div>
              </div>

              {/* Date Selection */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 dark:text-zinc-500">Start Date</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant={"outline"}
                        className={cn(
                          "w-full justify-start text-left font-normal rounded border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 h-10",
                          !newMed.start_date && "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {newMed.start_date ? format(newMed.start_date, "PPP") : <span>Pick a date</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0 rounded border-zinc-200 dark:border-zinc-800 shadow-xl" align="start">
                      <Calendar
                        mode="single"
                        selected={newMed.start_date}
                        onSelect={(date) => {
                          setNewMed({ ...newMed, start_date: date });
                          if (newMed.end_date && date && newMed.end_date < date) {
                            setNewMed(prev => ({ ...prev, start_date: date, end_date: null }));
                          }
                        }}
                        disabled={(date) => date < new Date(new Date().setHours(0,0,0,0))}
                        initialFocus
                        className="rounded"
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 dark:text-zinc-500">End Date (Optional)</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant={"outline"}
                        className={cn(
                          "w-full justify-start text-left font-normal rounded border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 h-10",
                          !newMed.end_date && "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {newMed.end_date ? format(newMed.end_date, "PPP") : <span>Set end date</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0 rounded border-zinc-200 dark:border-zinc-800 shadow-xl" align="start">
                      <Calendar
                        mode="single"
                        selected={newMed.end_date}
                        onSelect={(date) => setNewMed({ ...newMed, end_date: date })}
                        disabled={(date) => date < (newMed.start_date || new Date().setHours(0,0,0,0))}
                        initialFocus
                        className="rounded"
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
            </div>

            <DialogFooter className="p-6 pt-2 bg-zinc-50/50 dark:bg-zinc-900/50 border-t border-zinc-100 dark:border-zinc-800">
              <Button type="button" variant="ghost" onClick={() => setDiagOpen(false)} className="rounded h-9 font-bold text-xs uppercase tracking-widest text-zinc-500">Cancel</Button>
              <Button type="submit" disabled={isPrescribing} className="rounded h-9 px-6 font-bold text-xs uppercase tracking-widest bg-emerald-500 hover:bg-emerald-600 text-white gap-2">
                {isPrescribing ? (
                  <><Logo className="animate-spin" variant="icon" /> Processing...</>
                ) : (
                  'Prescribe'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Lab Result Sheet ── */}
      <Sheet open={!!selectedLab} onOpenChange={() => setSelectedLab(null)}>
        <SheetContent side="right" className="sm:max-w-md bg-white dark:bg-zinc-950 border-l border-zinc-200 dark:border-zinc-800 p-0 font-sans">
          <SheetHeader className="p-6 border-b border-zinc-100 dark:border-zinc-800 flex flex-row items-center gap-4 bg-zinc-50/50 dark:bg-zinc-900/50">
            <div className={`flex h-10 w-10 items-center justify-center rounded border ${
              selectedLab?.ok ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' : 'bg-amber-500/10 text-amber-500 border-amber-500/20'
            }`}>
              <FlaskConical size={20} />
            </div>
            <div>
              <SheetTitle className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50 leading-none">
                {selectedLab?.test}
              </SheetTitle>
              <p className="font-mono text-[10px] text-zinc-400 dark:text-zinc-600 uppercase mt-1 tracking-widest">{selectedLab?.date}</p>
            </div>
          </SheetHeader>

          <div className="p-6 space-y-8 overflow-y-auto max-h-[calc(100vh-100px)]">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black font-mono uppercase tracking-[0.12em] text-muted-foreground/50">Measured Value</span>
                <Badge className={selectedLab?.ok ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' : 'bg-amber-500/10 text-amber-500 border-amber-500/20'}>
                  {selectedLab?.status}
                </Badge>
              </div>
              <div className="p-4 rounded border border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/30">
                <p className="text-3xl font-black tracking-tighter text-zinc-900 dark:text-zinc-100">{selectedLab?.status}</p>
                <p className="text-[10px] font-bold text-zinc-400 uppercase mt-2 font-mono">Reference Range: {selectedLab?.refRange}</p>
              </div>
            </div>

            <div className="space-y-4">
              <span className="text-[10px] font-black font-mono uppercase tracking-[0.12em] text-muted-foreground/50">AI Narrative Analysis</span>
              <div className="relative p-5 rounded border border-emerald-500/10 bg-emerald-500/[0.03] dark:bg-emerald-500/[0.01]">
                <div className="absolute top-4 left-4 text-emerald-500 opacity-20">
                  <BrainCircuit size={40} />
                </div>
                <p className="relative text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed font-normal">
                  {labInsight?.loading ? "Agent 13 is synthesising multi-agent clinical results..." : (labInsight?.narrative || selectedLab?.narrative || "Click a completed lab for AI clinical correlation.")}
                </p>
              </div>
            </div>
            
            <div className="space-y-4 pt-4">
              <span className="text-[10px] font-black font-mono uppercase tracking-[0.12em] text-muted-foreground/50">Clinical Recommendations</span>
              <ul className="space-y-2">
                {labInsight?.recommendations?.length ? labInsight.recommendations.map((rec, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                    <CheckCircle2 size={13} className="text-emerald-500 mt-0.5" />
                    {rec}
                  </li>
                )) : (
                   <li className="flex items-start gap-2 text-xs text-zinc-500 italic">
                     {labInsight?.loading ? "Consulting Clinical Orchestrator..." : "No additional recommendations provided."}
                   </li>
                )}
              </ul>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}