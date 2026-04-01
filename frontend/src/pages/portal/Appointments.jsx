import React from 'react';
import { Card, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import {
  Calendar,
  Clock,
  Video,
  MapPin,
  XCircle,
  CalendarClock,
  ArrowRight,
  ExternalLink,
  Plus,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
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
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import Logo from '../../components/Logo';

/* ─────────────────────────────────────────────────────────────────────────────
   Requirements in tailwind.config.js:
     darkMode: 'class'
   That's all — every colour below is an explicit Tailwind zinc / emerald utility.
   Only `rounded` (4 px) is used — no rounded-md / rounded-lg anywhere.
   ───────────────────────────────────────────────────────────────────────────── */

const MONTHS = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
const monthLabel = (idx) => MONTHS[parseInt(idx, 10) - 1] ?? '???';

/* ── tiny atoms ─────────────────────────────────────────────────────────── */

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

function EmptySlate({ label }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 rounded border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 text-zinc-400 dark:text-zinc-600">
      <Calendar size={26} />
      <span className="text-[13px] font-medium">{label}</span>
    </div>
  );
}

/* ── main component ─────────────────────────────────────────────────────── */

export default function Appointments() {
  const { token } = useAuth();
  const navigate  = useNavigate();
  const [data, setData]       = React.useState([]);
  const [loading, setLoading] = React.useState(true);

  const fetchData = React.useCallback(() => {
    if (!token) return;
    setLoading(true);
    fetch('http://localhost:5000/api/patients/appointments', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(json => { setData(json); setLoading(false); })
      .catch(() => setLoading(false));
  }, [token]);

  React.useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCancel = async (id) => {
    try {
      const r = await fetch(`http://localhost:5000/api/appointments/${id}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (r.ok) {
        toast.success("Appointment removed from schedule");
        setData(prev => prev.map(a => a.id === id ? { ...a, status: 'cancelled' } : a));
      } else {
        toast.error("Failed to cancel appointment");
      }
    } catch {
      toast.error("Network error");
    }
  };

  const handleDirections = (apt) => {
    if (apt.type === 'Video Consult') {
      toast.info("Opening virtual consultation room...");
      // In a real app, logic to join call
    } else {
      const addr = encodeURIComponent(apt.location || "Main Medical Plaza");
      window.open(`https://www.google.com/maps/search/?api=1&query=${addr}`, '_blank');
    }
  };

  /* ── loading state ── */
  if (loading) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-zinc-400 dark:text-zinc-600">
       <Logo className='animate-spin' variant="icon"/>
        <span className="font-mono text-[11px] uppercase tracking-[0.15em]">
          Retrieving Schedule…
        </span>
      </div>
    );
  }

  const all      = Array.isArray(data) ? data : [];
  const upcoming = all.filter(a => a.status !== 'completed' && a.status !== 'cancelled');
  const past     = all.filter(a => a.status === 'completed');

  return (
    <div className="max-w-6xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500">
     

     <div className="gw-grid-bg" />
      <div className="gw-glow" />

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between pb-7 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-3.5">
          {/* icon pill */}
          <div className="flex h-10 w-10 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
            <CalendarClock size={18} />
          </div>
          <div>
            <h1 className="text-[19px] font-bold tracking-tight leading-none mb-1 text-zinc-900 dark:text-zinc-50">
              Appointments
            </h1>
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
              Manage your scheduled clinical sessions
            </p>
          </div>
        </div>

        <Button
          onClick={() => navigate('/portal/book')}
          className="h-9 rounded px-4 gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-[13px] shadow-none transition-colors"
        >
          <Plus size={14} />
          New Appointment
        </Button>
      </div>

      {/* ── Upcoming appointments ──────────────────────────────────────────── */}
      <section>
        <SectionLabel pulse>Upcoming</SectionLabel>

        {upcoming.length === 0 ? (
          <EmptySlate label="No upcoming appointments" />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {upcoming.map((apt) => {
              const [, mm, dd] = (apt.date ?? '').split('-');
              const isVideo    = apt.type === 'Video Consult';
              const isScheduled = apt.status === 'scheduled';

              return (
                <Card
                  key={apt.id}
                  className="
                    rounded border border-zinc-200 dark:border-zinc-800
                    bg-white dark:bg-zinc-900
                    shadow-none overflow-hidden
                    transition-all duration-150
                    hover:border-emerald-500/40
                    hover:shadow-[0_0_0_1px_rgba(62,207,142,0.12),0_4px_16px_rgba(0,0,0,0.06)]
                    dark:hover:shadow-[0_0_0_1px_rgba(62,207,142,0.10),0_4px_20px_rgba(0,0,0,0.5)]
                  "
                >
                  <CardContent className="p-0">

                    {/* card body */}
                    <div className="p-5 space-y-4">

                      {/* top: doc info + status badge */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">

                          {/* date tile */}
                          <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/60">
                            <span className="font-mono text-[9px] font-bold text-emerald-500 uppercase leading-none">
                              {monthLabel(mm)}
                            </span>
                            <span className="text-[15px] font-bold text-zinc-900 dark:text-zinc-50 leading-none mt-0.5">
                              {dd ?? '?'}
                            </span>
                          </div>

                          <div>
                            <p className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug">
                              {apt.doctor}
                            </p>
                            <p className="text-[12px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {apt.specialty}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1.5">
                          <Badge
                            className={`
                              rounded font-mono text-[10px] font-bold uppercase tracking-wide
                              border px-2 h-5 shrink-0 pointer-events-none
                              ${isScheduled
                                ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/10'
                                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'}
                            `}
                          >
                            {apt.status}
                          </Badge>
                          {apt.doctor_is_busy && (
                            <Badge className="rounded font-mono text-[9px] font-bold border bg-rose-500/10 text-rose-500 border-rose-500/25 hover:bg-rose-500/10 px-1.5 h-4 pointer-events-none">
                              Delayed / Busy
                            </Badge>
                          )}
                        </div>
                      </div>

                      {/* meta: time + location */}
                      <div className="grid grid-cols-2 gap-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-600 mb-1">
                            Time
                          </p>
                          <div className="flex items-center gap-1.5 text-[12px] font-medium text-zinc-600 dark:text-zinc-300">
                            <Clock size={11} className="text-emerald-500 shrink-0" />
                            {apt.time} · 20 min
                          </div>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-600 mb-1">
                            Location
                          </p>
                          <div className="flex items-center gap-1.5 text-[12px] font-medium text-zinc-600 dark:text-zinc-300 overflow-hidden">
                            {isVideo
                              ? <Video  size={11} className="text-emerald-500 shrink-0" />
                              : <MapPin size={11} className="text-emerald-500 shrink-0" />}
                            <span className="truncate">{apt.location}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* card footer */}
                      <div className="flex items-center gap-2 px-4 py-2.5 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
                        <Button
                          variant="outline"
                          onClick={() => handleDirections(apt)}
                          className="
                            flex-1 h-8 rounded gap-1.5 text-[12px] font-semibold shadow-none
                            border-zinc-200 dark:border-zinc-700
                            text-zinc-600 dark:text-zinc-300
                            bg-white dark:bg-transparent
                            hover:border-emerald-500/40 hover:text-emerald-500 hover:bg-emerald-500/5
                            transition-colors
                          "
                        >
                          {isVideo ? 'Join Call' : 'Get Directions'}
                          <ExternalLink size={11} />
                        </Button>

                        <AlertDialog>
                          <AlertDialogTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Cancel appointment"
                                className="h-8 w-8 rounded shrink-0 text-zinc-400 dark:text-zinc-600 hover:bg-rose-500/10 hover:text-rose-500 transition-colors shadow-none"
                              >
                                <XCircle size={14} />
                              </Button>
                            }
                          />
                          <AlertDialogContent className="rounded border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-[16px] font-bold text-zinc-900 dark:text-zinc-50">
                                Cancel Appointment?
                              </AlertDialogTitle>
                              <AlertDialogDescription className="text-[13px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                                This will permanently remove your session with <span className="font-semibold text-zinc-900 dark:text-zinc-50">{apt.doctor}</span>. This action cannot be undone. Are you sure you want to proceed?
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="gap-2">
                              <AlertDialogCancel className="h-9 rounded border-zinc-200 dark:border-zinc-700 bg-transparent text-zinc-900 dark:text-zinc-50 hover:bg-zinc-50 dark:hover:bg-zinc-800 font-semibold text-[13px]">
                                Keep Appointment
                              </AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleCancel(apt.id)}
                                className="h-9 rounded bg-rose-500 hover:bg-rose-400 text-white font-semibold text-[13px] shadow-none"
                              >
                                Yes, Cancel
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>

                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* ── Clinical history table ─────────────────────────────────────────── */}
      <section>
        <SectionLabel>Clinical History</SectionLabel>

        {past.length === 0 ? (
          <EmptySlate label="No past appointments" />
        ) : (
          <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
                      {['Provider', 'Date & Time', 'Specialty', 'Outcome', ''].map((h, i) => (
                        <th
                          key={i}
                          className={`
                            px-5 py-3
                            text-[11px] font-semibold uppercase tracking-[0.07em]
                            text-zinc-400 dark:text-zinc-500 whitespace-nowrap
                            ${i === 4 ? 'text-right' : ''}
                          `}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {past.map((apt) => (
                      <tr key={apt.id} className="group transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40">

                        {/* provider */}
                        <td className="px-5 py-3.5 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50 whitespace-nowrap">
                          {apt.doctor}
                        </td>

                        {/* date + time */}
                        <td className="px-5 py-3.5 font-mono text-[12px] text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                          {apt.date} · {apt.time}
                        </td>

                        {/* specialty tag */}
                        <td className="px-5 py-3.5">
                          <span className="
                            inline-block rounded border
                            border-zinc-200 dark:border-zinc-700
                            bg-zinc-100 dark:bg-zinc-800
                            px-2 py-0.5
                            font-mono text-[10px] font-semibold uppercase tracking-wide
                            text-zinc-500 dark:text-zinc-400
                          ">
                            {apt.specialty}
                          </span>
                        </td>

                        {/* outcome */}
                        <td className="px-5 py-3.5">
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-emerald-500">
                            <CheckCircle2 size={13} />
                            Completed
                          </span>
                        </td>

                        {/* action */}
                        <td className="px-5 py-3.5 text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="
                              h-7 w-7 rounded
                              text-zinc-300 dark:text-zinc-700
                              opacity-0 group-hover:opacity-100
                              hover:bg-emerald-500/10 hover:text-emerald-500
                              transition-all
                            "
                          >
                            <ArrowRight size={13} />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </section>

      {/* ── Footer ─────────────────────────────────────────────────────────── */}
      <footer className="flex items-center justify-center gap-5 pt-6 border-t border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          <Calendar size={11} />
          ICS Sync Enabled
        </div>
        <div className="h-3 w-px bg-zinc-200 dark:bg-zinc-800" />
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          <Video size={11} />
          HIPAA-Compliant Video
        </div>
      </footer>

    </div>
  );
}