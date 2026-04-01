import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import {
  Calendar,
  FileText,
  MessageSquare,
  Bell,
  User,
  Clock,
  ShieldCheck,
  ArrowRight,
  HeartPulse,
  Loader2,
  Activity,
  Plus,
  CheckCircle2,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Logo from '../../components/Logo';
import { useDashboardData } from '../../hooks/useDashboardData';

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) used — no rounded-md / rounded-lg / rounded-xl anywhere.
   ───────────────────────────────────────────────────────────────────────────── */

/* ── atoms ──────────────────────────────────────────────────────────────── */

function SectionLabel({ pulse = false, children }) {
  return (
    <div className="flex items-center gap-2 mb-4">
      {pulse && (
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_6px_rgba(62,207,142,0.8)]" />
      )}
      <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-500">
        {children}
      </span>
    </div>
  );
}

function IconBox({ children, className = '' }) {
  return (
    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded border ${className}`}>
      {children}
    </div>
  );
}

/* ── main ───────────────────────────────────────────────────────────────── */

export default function PortalDashboard() {
  const navigate       = useNavigate();
  const { user, token } = useAuth();
  const { data, loading, error } = useDashboardData();

  const cleanString = (str) => {
    if (!str) return str;
    let s = String(str);
    // Handle literal strings like "b'Eswar'" or "b\'Eswar\'"
    for(let i=0; i<5; i++) {
        s = s.replace(/^[bB]['"]/, '').replace(/['"]$/, '');
        s = s.replace(/^b\\['"]/, '').replace(/\\['"]$/, '');
    }
    return s.trim();
  };

  /* loading */
  if (loading) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-zinc-400 dark:text-zinc-600">
        <Logo variant="icon" className='animate-spin'/>
        <span className="font-mono text-[11px] uppercase tracking-[0.15em]">Syncing Health Data…</span>
      </div>
    );
  }

  const appointments = data?.appointments || [];
  const medications  = data?.medications  || [];
  const aiInsights   = data?.ai_insights   || [];
  const summary      = aiInsights[0] || data?.summary || 'No recent health alerts.';
  const documents    = data?.documents    || [];
  const healthScore  = data?.health_score ?? 0;
  const vitals       = data?.vitals       ?? {};

  return (
    <div className="max-w-6xl mx-auto px-4 pb-16 space-y-8 animate-in fade-in slide-in-from-bottom-3 duration-500">
      
      <div className="gw-grid-bg" />
      <div className="gw-glow" />
      {/* ── Page header ─────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-7 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-3.5">
          <IconBox className="border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
            <Activity size={18} />
          </IconBox>
          <div>
            <h1 className="text-[19px] font-bold tracking-tight leading-none mb-1 text-zinc-900 dark:text-zinc-50">
              Welcome, {cleanString(data?.patient_name) || cleanString(user?.name) || 'Patient'}
            </h1>
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
              Your health at a glance — manage your care journey here.
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          onClick={() => navigate('/portal/notifications')}
          className="h-9 rounded gap-2 border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent text-zinc-600 dark:text-zinc-300 text-[13px] font-semibold shadow-none hover:border-emerald-500/40 hover:text-emerald-500 hover:bg-emerald-500/5 transition-colors"
        >
          <Bell size={14} />
          Notifications
          <Badge className={`rounded font-mono text-[10px] font-bold border px-1.5 h-4 pointer-events-none ${data?.unread_notifs > 0 ? "bg-red-500/10 text-red-500 border-red-500/20" : "bg-zinc-500/10 text-zinc-500 border-zinc-500/20"}`}>
            {data?.unread_notifs || 0}
          </Badge>
        </Button>
      </div>

      {/* ── Main grid ───────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* ── Left: Appointments (2 cols) ── */}
        <Card className="lg:col-span-2 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none">
          <CardHeader className="flex flex-row items-center justify-between px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <Calendar size={15} className="text-emerald-500" />
              <CardTitle className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
                Upcoming Appointments
              </CardTitle>
            </div>
            <button
              onClick={() => navigate('/portal/appointments')}
              className="text-[12px] font-semibold text-emerald-500 hover:text-emerald-400 transition-colors"
            >
              View all
            </button>
          </CardHeader>

          <CardContent className="px-5 py-5 space-y-3">
            {appointments.length > 0 ? appointments.map((appt, i) => {
              const d       = new Date(appt.scheduled_at || appt.date);
              const mon     = d.toLocaleDateString('en-US', { month: 'short' });
              const day     = d.getDate();
              const timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

              return (
                <div
                  key={i}
                  className="
                    flex items-center justify-between p-3.5 rounded
                    border border-zinc-100 dark:border-zinc-800
                    bg-zinc-50 dark:bg-zinc-800/40
                    hover:border-emerald-500/30 hover:bg-emerald-500/5
                    dark:hover:border-emerald-500/20 dark:hover:bg-emerald-500/5
                    transition-all cursor-pointer group
                  "
                >
                  <div className="flex items-center gap-3">
                    {/* date tile */}
                    <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900">
                      <span className="font-mono text-[9px] font-bold text-emerald-500 uppercase leading-none">{mon}</span>
                      <span className="text-[15px] font-bold text-zinc-900 dark:text-zinc-50 leading-none mt-0.5">{day}</span>
                    </div>
                    <div>
                      <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">{appt.type}</p>
                      <div className="flex flex-col gap-0.5 mt-0.5">
                        <p className="flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <User size={10} />
                          {appt.doctor_name} · {timeStr}
                        </p>
                        <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
                          {appt.duration}m duration {appt.wait_mins ? `· ~${appt.wait_mins}m wait` : ''} 
                          {appt.priority && appt.priority > 7 ? ' · High Priority' : ''}
                        </p>
                        {appt.notes && (
                           <p className="text-[10px] italic text-zinc-400 dark:text-zinc-600 truncate max-w-[180px]">
                             "{appt.notes}"
                           </p>
                        )}
                      </div>
                    </div>
                  </div>
                  <Badge className="rounded font-mono text-[10px] font-bold uppercase tracking-wide border px-2 h-5 pointer-events-none bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/10">
                    {appt.status}
                  </Badge>
                </div>
              );
            }) : (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-zinc-400 dark:text-zinc-600">
                <Calendar size={24} />
                <p className="text-[13px] font-medium">No upcoming appointments</p>
              </div>
            )}

            <Button
              onClick={() => navigate('/portal/book')}
              className="w-full h-9 rounded mt-2 gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-[13px] shadow-none transition-colors"
            >
              <Plus size={14} />
              Book New Consultation
            </Button>
          </CardContent>
        </Card>

        {/* ── Right column ── */}
        <div className="space-y-4">

          {/* Health Score / Vitals card */}
          <Card
            onClick={() => navigate('/portal/vitals')}
            className="
              rounded border border-zinc-200 dark:border-zinc-800
              bg-white dark:bg-zinc-900 shadow-none overflow-hidden
              cursor-pointer transition-all duration-150
              hover:border-emerald-500/40
              hover:shadow-[0_0_0_1px_rgba(62,207,142,0.12),0_4px_16px_rgba(0,0,0,0.06)]
              dark:hover:shadow-[0_0_0_1px_rgba(62,207,142,0.10),0_4px_20px_rgba(0,0,0,0.4)]
            "
          >
            <CardHeader className="px-5 pt-5 pb-3 border-b border-zinc-100 dark:border-zinc-800 flex flex-row items-center justify-between">
              <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-500">
                Live Biometrics
              </CardTitle>
              <TrendingUp size={14} className="text-emerald-500" />
            </CardHeader>
            <CardContent className="px-5 py-4 space-y-4">
              {/* score */}
              <div className="flex items-end gap-2">
                <span className={`font-mono text-4xl font-bold leading-none ${healthScore > 80 ? 'text-emerald-500' : 'text-amber-500'}`}>
                  {healthScore || '--'}
                </span>
                <span className="text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 mb-1 uppercase tracking-wide">
                  Score
                </span>
              </div>

              {/* vitals grid */}
              {Object.keys(vitals).length > 0 ? (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {Object.entries(vitals).slice(0, 4).map(([label, value], i) => (
                    <div
                      key={i}
                      className="flex flex-col rounded border border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/40 px-3 py-1.5"
                    >
                      <span className="font-mono text-[9px] font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                        {label}
                      </span>
                      <span className="font-mono text-[12px] font-bold text-emerald-500">
                        {value}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-zinc-400 dark:text-zinc-600 italic">No vitals synced.</p>
              )}

              {/* summary note */}
              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800">
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed italic line-clamp-2">
                    "{summary}"
                  </p>
              </div>
            </CardContent>
          </Card>

          {/* Recent Documents */}
          <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
            <CardHeader className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
              <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-500">
                Recent Documents
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {documents.length > 0 ? documents.map((doc, i) => (
                <div
                  key={i}
                  onClick={() => navigate('/portal/records')}
                  className="flex items-center gap-3 px-5 py-3 border-b border-zinc-100 dark:border-zinc-800 last:border-0 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer group transition-colors"
                >
                  <FileText size={14} className="text-zinc-400 dark:text-zinc-600 group-hover:text-emerald-500 transition-colors shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[12px] font-semibold text-zinc-800 dark:text-zinc-200 truncate">{doc.name}</p>
                    <p className="font-mono text-[10px] text-zinc-400 dark:text-zinc-600 uppercase">{doc.date}</p>
                  </div>
                  <Clock size={11} className="text-zinc-300 dark:text-zinc-700 group-hover:text-emerald-500 transition-colors shrink-0" />
                </div>
              )) : (
                <p className="px-5 py-4 text-[12px] text-zinc-400 dark:text-zinc-600 italic">No recent documents.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ── Bottom action cards ──────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

        {/* Medication Reminder */}
        <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none">
          <CardContent className="flex items-start gap-4 p-5">
            <IconBox className="border-orange-500/20 bg-orange-500/10 text-orange-500 mt-0.5">
              <HeartPulse size={18} />
            </IconBox>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-50 mb-1">
                Medication Reminder
              </p>
              {medications.length > 0 ? (
                <div className="space-y-3">
                  {medications.slice(0, 3).map(med => (
                    <div key={med.id} className="flex flex-col gap-0.5 group/med transition-all">
                      <div className="flex items-center justify-between">
                         <p className="text-[13px] font-medium text-zinc-700 dark:text-zinc-300 truncate">
                           {med.name} <span className="text-zinc-400 dark:text-zinc-500 font-normal">{med.dosage}</span>
                         </p>
                         <Badge variant="outline" className="text-[9px] h-4 px-1.5 font-mono border-emerald-500/20 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5">
                           {Math.round(med.adherence_score || 100)}%
                         </Badge>
                      </div>
                      <p className="text-[11px] text-zinc-400 dark:text-zinc-500">{med.frequency} · {med.route || 'Oral'}</p>
                    </div>
                  ))}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => navigate('/portal/medications')}
                    className="h-7 w-full border border-dashed border-zinc-200 dark:border-zinc-800 rounded bg-zinc-50/50 dark:bg-zinc-800/20 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400 font-semibold text-[11px] mt-1 transition-colors"
                  >
                    View All & Log Doses
                    <ArrowRight size={10} className="ml-1" />
                  </Button>
                </div>
              ) : (
                <p className="text-[12px] text-zinc-500 dark:text-zinc-400 italic">No active medications synced.</p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* AI Health Assistant */}
        <Card className="rounded border border-emerald-500/20 bg-emerald-500/5 dark:bg-emerald-500/[0.04] shadow-none">
          <CardContent className="flex items-start gap-4 p-5">
            <div className="relative mt-0.5">
              <IconBox className="border-emerald-500/30 bg-emerald-500/15 text-emerald-500">
                <MessageSquare size={18} />
              </IconBox>
              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-900 animate-pulse" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-50 mb-1">
                AI Health Assistant
              </p>
              <p className="text-[12px] text-zinc-500 dark:text-zinc-400 mb-3">
                {cleanString(data?.patient_info?.first_name) || cleanString(user?.name?.split(' ')[0]) || 'Hi'}, your AI is ready to answer questions about your recent health summary.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/portal/chat')}
                className="h-8 rounded gap-1.5 border-emerald-500/30 bg-white dark:bg-transparent text-emerald-600 dark:text-emerald-400 font-semibold text-[12px] shadow-none hover:bg-emerald-500/10 hover:border-emerald-500/50 transition-colors"
              >
                Open Consultation
                <ArrowRight size={12} />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Symptom Checker banner ───────────────────────────────────────── */}
      <Card
        onClick={() => navigate('/portal/symptoms')}
        className="
          rounded border border-zinc-200 dark:border-zinc-800
          bg-white dark:bg-zinc-900 shadow-none overflow-hidden
          cursor-pointer transition-all duration-150 group
          hover:border-emerald-500/40
          hover:shadow-[0_0_0_1px_rgba(62,207,142,0.12),0_6px_24px_rgba(0,0,0,0.07)]
          dark:hover:shadow-[0_0_0_1px_rgba(62,207,142,0.10),0_6px_24px_rgba(0,0,0,0.5)]
        "
      >
        <CardContent className="flex flex-col sm:flex-row items-center justify-between gap-6 p-6">
          <div className="flex items-center gap-4">
            <IconBox className="h-12 w-12 border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
              <Activity size={22} />
            </IconBox>
            <div>
              <p className="text-[16px] font-bold text-zinc-900 dark:text-zinc-50 tracking-tight mb-0.5">
                Symptom Checker
              </p>
              <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
                Get an instant AI-powered triage report and next steps.
              </p>
            </div>
          </div>
          <Button className="h-9 rounded px-5 gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-[13px] shadow-none transition-colors shrink-0">
            Start Analysis
            <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
          </Button>
        </CardContent>
      </Card>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-center gap-1.5 pt-4 border-t border-zinc-100 dark:border-zinc-800">
        <ShieldCheck size={12} className="text-zinc-300 dark:text-zinc-700" />
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-zinc-300 dark:text-zinc-700">
          HIPAA Secure Portal
        </span>
      </div>

    </div>
  );
}