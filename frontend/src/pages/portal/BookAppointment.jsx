import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Input } from '../../components/ui/input';
import {
  Calendar,
  ChevronRight,
  Check,
  Clock,
  Star,
  ArrowRight,
  ArrowLeft,
  Loader2,
  Video,
  ShieldCheck,
  CalendarClock,
  Search,
  User,
  Sparkles,
} from 'lucide-react';

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) — no rounded-md / rounded-lg / rounded-xl anywhere.
   ───────────────────────────────────────────────────────────────────────────── */

/* ── atoms ──────────────────────────────────────────────────────────────── */

function SectionLabel({ children }) {
  return (
    <p className="text-[11px] font-semibold font-mono uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-500 mb-3">
      {children}
    </p>
  );
}

function StepTab({ number, label, active, done, onClick }) {
  return (
    <button
      onClick={onClick}
      disabled={!active && !done}
      className={`
        flex items-center gap-2 px-3 py-2 rounded border text-[11px] font-semibold font-mono
        uppercase tracking-wide transition-all duration-150
        ${active
          ? 'bg-emerald-500 text-zinc-950 border-emerald-500 shadow-[0_0_12px_rgba(62,207,142,0.2)]'
          : done
            ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/25 hover:bg-emerald-500/15 cursor-pointer'
            : 'bg-transparent text-zinc-400 dark:text-zinc-600 border-zinc-200 dark:border-zinc-800 cursor-not-allowed opacity-50'}
      `}
    >
      <span className={`
        flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold
        ${active ? 'bg-zinc-950/20' : done ? 'bg-emerald-500 text-white' : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-500'}
      `}>
        {done ? <Check size={8} strokeWidth={3} /> : number}
      </span>
      {label}
    </button>
  );
}

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/* ════════════════════════════════════════════════════════════
   STEP 1 — Doctor selection
════════════════════════════════════════════════════════════ */
function StepDoctors({ doctors, selectedDoctor, onSelect }) {
  const [query, setQuery] = useState('');
  const filtered = doctors.filter(d =>
    d.name.toLowerCase().includes(query.toLowerCase()) ||
    d.specialty.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Search */}
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-600 pointer-events-none" />
        <Input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search by name or specialty…"
          className="h-10 rounded border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 pl-9 text-[13px] font-medium placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus-visible:ring-emerald-500/30 focus-visible:border-emerald-500/50"
        />
      </div>

      {/* Doctor grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {filtered.map(doc => {
          const isSelected = selectedDoctor?.id === doc.id;
          const isOnline   = doc.is_on_duty;
          const isBusy     = doc.is_busy;
          return (
            <button
              key={doc.id}
              onClick={() => onSelect(doc)}
              className={`
                text-left rounded border overflow-hidden transition-all duration-150 cursor-pointer group
                ${isSelected
                  ? 'border-emerald-500 shadow-[0_0_0_3px_rgba(62,207,142,0.12),0_4px_20px_rgba(0,0,0,0.08)] dark:shadow-[0_0_0_3px_rgba(62,207,142,0.10),0_4px_20px_rgba(0,0,0,0.5)] bg-white dark:bg-zinc-900'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-emerald-500/40'}
                ${isBusy ? 'opacity-70' : ''}
              `}
            >
              {/* Avatar area */}
              <div className="relative h-28 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 flex items-center justify-center">
                <div className={`
                  flex h-14 w-14 items-center justify-center rounded border text-2xl
                  transition-transform duration-200 group-hover:scale-105
                  ${isSelected
                    ? 'border-emerald-500/30 bg-white dark:bg-zinc-900'
                    : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900'}
                `}>
                  {doc.image}
                </div>
                {/* Online dot */}
                {isOnline && !isBusy && (
                  <span className="absolute top-3 right-3 h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(62,207,142,0.8)] animate-pulse" />
                )}
                {/* Busy indicator */}
                {isBusy && (
                  <span className="absolute top-3 right-3 h-2 w-2 rounded-full bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.8)]" />
                )}
                {/* Selected badge */}
                {isSelected && (
                  <span className="absolute top-2.5 left-2.5">
                    <Badge className="rounded font-mono text-[9px] font-bold border bg-emerald-500/10 text-emerald-500 border-emerald-500/25 hover:bg-emerald-500/10 px-1.5 h-4 pointer-events-none gap-1">
                      <Check size={8} strokeWidth={3} /> Selected
                    </Badge>
                  </span>
                )}
                {/* Busy badge */}
                {isBusy && (
                  <span className="absolute top-2.5 left-2.5">
                    <Badge className="rounded font-mono text-[9px] font-bold border bg-rose-500/10 text-rose-500 border-rose-500/25 hover:bg-rose-500/10 px-1.5 h-4 pointer-events-none gap-1">
                      Closed / Busy
                    </Badge>
                  </span>
                )}
              </div>

              {/* Info */}
              <div className="p-3.5 space-y-2">
                <div>
                  <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug">{doc.name}</p>
                  <p className="font-mono text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wide mt-0.5">{doc.specialty}</p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800">
                  <Badge className="rounded font-mono text-[10px] font-bold border bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 hover:bg-amber-500/10 px-1.5 h-4 pointer-events-none gap-0.5">
                    <Star size={8} className="fill-current" /> {doc.rating}
                  </Badge>
                  <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-600">
                    {doc.is_busy ? 'Closed' : (doc.is_on_duty ? 'Online Now' : 'Available Today')}
                  </span>
                </div>
              </div>
            </button>
          );
        })}

        {filtered.length === 0 && (
          <div className="col-span-full py-16 flex flex-col items-center gap-3 rounded border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 text-zinc-400 dark:text-zinc-600">
            <User size={24} />
            <p className="font-mono text-[12px]">No doctors match your search.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   STEP 2 — Date & Slot
════════════════════════════════════════════════════════════ */
function StepSlots({ selectedDoctor, selectedDate, setSelectedDate, slots, loading, selectedSlot, setSelectedSlot, onBook, user }) {
  const today        = new Date();
  const year         = today.getFullYear();
  const month        = today.getMonth();
  const daysInMonth  = new Date(year, month + 1, 0).getDate();
  const firstDow     = new Date(year, month, 1).getDay();
  const todayNum     = today.getDate();
  const monthName    = today.toLocaleString('default', { month: 'long', year: 'numeric' });

  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

      {/* ── Left col: calendar + slots + confirm ── */}
      <div className="lg:col-span-2 space-y-5">

        {/* Calendar card */}
        <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none">
          <CardHeader className="px-5 pt-5 pb-3 border-b border-zinc-100 dark:border-zinc-800 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">Choose a date</CardTitle>
              <p className="font-mono text-[11px] text-zinc-400 dark:text-zinc-600 mt-0.5">{monthName}</p>
            </div>
            {selectedDate && (
              <Badge className="rounded font-mono text-[10px] font-bold border bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/10 px-2 h-5 pointer-events-none">
                {selectedDate}
              </Badge>
            )}
          </CardHeader>
          <CardContent className="px-5 py-4">
            {/* Day headers */}
            <div className="grid grid-cols-7 gap-1 mb-2">
              {DAYS.map(d => (
                <div key={d} className="text-center font-mono text-[9px] font-bold text-zinc-400 dark:text-zinc-600 uppercase py-1">
                  {d}
                </div>
              ))}
            </div>
            {/* Day cells */}
            <div className="grid grid-cols-7 gap-1">
              {cells.map((day, i) => {
                if (!day) return <div key={`e-${i}`} />;
                const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const isPast  = day < todayNum;
                const isSel   = selectedDate === dateStr;
                return (
                  <button
                    key={day}
                    disabled={isPast}
                    onClick={() => !isPast && setSelectedDate(dateStr)}
                    className={`
                      h-9 w-full flex items-center justify-center text-[12px] font-semibold rounded transition-all duration-150
                      ${isPast
                        ? 'opacity-25 cursor-not-allowed text-zinc-400'
                        : isSel
                          ? 'bg-emerald-500 text-zinc-950 shadow-[0_0_0_2px_rgba(62,207,142,0.25)] font-bold'
                          : 'text-zinc-600 dark:text-zinc-400 hover:bg-emerald-500/10 hover:text-emerald-500 cursor-pointer'}
                    `}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Slots */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <SectionLabel>Available Time Slots</SectionLabel>
            <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-600">{selectedDate}</span>
          </div>

          {loading ? (
            <div className="py-14 flex flex-col items-center justify-center gap-4 rounded border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40">
               <Loader2 className="animate-spin" variant="icon" />
               <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-zinc-400 dark:text-zinc-600">Syncing Available Slots…</p>
            </div>
          ) : slots.length > 0 ? (
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
              {slots.map((slot, i) => {
                const isSel = selectedSlot === slot.time;
                return (
                  <button
                    key={i}
                    disabled={!slot.available}
                    onClick={() => slot.available && setSelectedSlot(slot.time)}
                    className={`
                      relative h-14 rounded border flex flex-col items-center justify-center gap-0.5 transition-all duration-150
                      ${!slot.available
                        ? 'opacity-30 cursor-not-allowed border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-400'
                        : isSel
                          ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shadow-[0_0_0_2px_rgba(62,207,142,0.15)] cursor-pointer'
                          : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:border-emerald-500/40 hover:text-emerald-500 hover:bg-emerald-500/5 cursor-pointer'}
                    `}
                  >
                    <span className="font-mono text-[13px] font-bold">{slot.time}</span>
                    <span className="font-mono text-[9px] opacity-60">{slot.available ? 'Open' : 'Taken'}</span>
                    {isSel && (
                      <span className="absolute top-1.5 right-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500">
                        <Check size={8} strokeWidth={3} className="text-zinc-950" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-14 flex flex-col items-center gap-3 rounded border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 text-zinc-400 dark:text-zinc-600">
              <Clock size={22} className={selectedDoctor?.is_busy ? 'text-rose-500' : ''} />
              <p className="font-mono text-[12px]">
                {selectedDoctor?.is_busy 
                  ? "Doctor's schedule is currently full/closed." 
                  : "No slots available for this date."}
              </p>
            </div>
          )}
        </div>

        {/* Confirm button */}
        <Button
          onClick={onBook}
          disabled={!selectedSlot || loading}
          className="w-full h-10 rounded gap-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-[13px] shadow-none disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          {loading ? (
            <><Loader2 size={14} className="animate-spin" /> Confirming…</>
          ) : (
            <> Confirm Appointment <ArrowRight size={14} /></>
          )}
        </Button>
      </div>

      {/* ── Right col: doctor summary ── */}
      <div className="space-y-4">

        {/* Doctor card */}
        <Card className="rounded border border-emerald-500/20 bg-emerald-500/5 dark:bg-emerald-500/[0.04] shadow-none">
          <CardContent className="p-5 space-y-4">
            <SectionLabel>Selected Professional</SectionLabel>
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-2xl">
                {selectedDoctor.image}
              </div>
              <div>
                <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">{selectedDoctor.name}</p>
                <p className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400 uppercase tracking-wide mt-0.5">{selectedDoctor.specialty}</p>
              </div>
            </div>
            <div className="space-y-2 pt-1">
              {[
                { icon: <Video size={12} />,    label: 'Telehealth ready' },
                { icon: <Clock size={12} />,    label: '20 min session' },
                { icon: <Star  size={12} />,    label: `Rating: ${selectedDoctor.rating}` },
              ].map(({ icon, label }) => (
                <div key={label} className="flex items-center gap-2 text-[12px] text-zinc-500 dark:text-zinc-400">
                  <span className="text-emerald-500">{icon}</span>
                  {label}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Booking summary */}
        {selectedSlot && (
          <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none">
            <CardContent className="p-5 space-y-3">
              <SectionLabel>Booking Summary</SectionLabel>
              {[
                { l: 'Date',   v: selectedDate },
                { l: 'Time',   v: selectedSlot },
                { l: 'Doctor', v: selectedDoctor.name },
              ].map(({ l, v }) => (
                <div key={l} className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-zinc-400 dark:text-zinc-600">{l}</span>
                  <span className="text-[12px] font-semibold text-zinc-800 dark:text-zinc-200">{v}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Patient verification */}
        <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none">
          <CardContent className="p-5 space-y-3">
            <SectionLabel>Patient Verification</SectionLabel>
            <div>
              <p className="font-mono text-[10px] text-zinc-400 dark:text-zinc-600 mb-1">Identity</p>
              <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">{user?.name || 'Verified Patient'}</p>
            </div>
            <div className="flex items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_6px_rgba(62,207,142,0.8)]" />
              <span className="text-[11px] font-semibold text-emerald-500">Active & Synchronised</span>
            </div>
            <p className="font-mono text-[10px] text-zinc-400 dark:text-zinc-600 leading-relaxed pt-2 border-t border-zinc-100 dark:border-zinc-800">
              Details will be auto-committed to your Smart EHR.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   STEP 3 — Confirmation
════════════════════════════════════════════════════════════ */
function StepConfirmation({ selectedDoctor, selectedDate, selectedSlot, bookingStatus, onNewBooking, navigate }) {
  return (
    <div className="flex flex-col items-center gap-8 py-16">
      {/* Success icon */}
      <div className="relative flex items-center justify-center">
        <div className="flex h-20 w-20 items-center justify-center rounded border-2 border-emerald-500 bg-emerald-500/10 text-emerald-500 z-10">
          <Check size={32} strokeWidth={2.5} />
        </div>
        <span className="absolute inset-0 rounded border border-emerald-500/30 animate-ping opacity-30" />
      </div>

      {/* Heading */}
      <div className="text-center space-y-2 max-w-md">
        <h2 className="text-[24px] font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Appointment Confirmed
        </h2>
        <p className="text-[13px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
          Your consultation with{' '}
          <span className="font-semibold text-zinc-800 dark:text-zinc-200">{selectedDoctor?.name}</span> is booked for{' '}
          <span className="font-semibold text-emerald-500">{selectedDate}</span> at{' '}
          <span className="font-semibold text-emerald-500">{selectedSlot}</span>.
          Calendar invite and telehealth credentials have been dispatched.
        </p>
      </div>

      {/* Details card */}
      <Card className="w-full max-w-sm rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none">
        <CardContent className="p-5 space-y-3">
          {[
            { l: 'Doctor', v: selectedDoctor?.name },
            { l: 'Date',   v: selectedDate },
            { l: 'Time',   v: selectedSlot },
            { l: 'Ref',    v: bookingStatus?.agent_confirmation || bookingStatus?.appointment_id || 'PENDING' },
          ].map(({ l, v }) => (
            <div key={l} className="flex items-center justify-between">
              <span className="font-mono text-[11px] text-zinc-400 dark:text-zinc-600">{l}</span>
              <span className="text-[12px] font-semibold text-zinc-800 dark:text-zinc-200">{v}</span>
            </div>
          ))}
          <div className="flex items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_6px_rgba(62,207,142,0.8)]" />
            <span className="font-mono text-[10px] text-emerald-500">Synchronising with EHR…</span>
          </div>
        </CardContent>
      </Card>

      {/* Actions */}
      <div className="flex gap-3 flex-wrap justify-center">
        <Button
          onClick={onNewBooking}
          className="h-10 rounded px-6 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-[13px] shadow-none transition-colors"
        >
          New Booking
        </Button>
        <Button
          variant="outline"
          onClick={() => navigate('/portal')}
          className="h-10 rounded px-6 border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent text-zinc-600 dark:text-zinc-300 font-semibold text-[13px] shadow-none hover:border-emerald-500/40 hover:text-emerald-500 hover:bg-emerald-500/5 transition-colors"
        >
          Back to Hub
        </Button>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   MAIN PAGE
════════════════════════════════════════════════════════════ */
export default function BookAppointment() {
  const { token, user } = useAuth();
  const navigate        = useNavigate();

  const [step,           setStep]           = useState(1);
  const [loading,        setLoading]        = useState(false);
  const [doctors,        setDoctors]        = useState([]);
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [selectedDate,   setSelectedDate]   = useState(new Date().toISOString().split('T')[0]);
  const [slots,          setSlots]          = useState([]);
  const [selectedSlot,   setSelectedSlot]   = useState(null);
  const [bookingStatus,  setBookingStatus]  = useState(null);

  /* fetch doctors */
  React.useEffect(() => {
    fetch('http://localhost:5000/api/clinical/doctors', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(data => {
        const doctorsList = data.doctors || data;
        if (!doctorsList || !Array.isArray(doctorsList) || !doctorsList.length) {
          setDoctors([]);
          return;
        }
        const list = doctorsList.map(d => ({
          ...d,
          rating: (4.5 + Math.random() * 0.5).toFixed(1),
          image: d.name?.match(/Sarah|Elena|Jane/) ? '👩‍⚕️' : '👨‍⚕️',
          availability: d.is_busy ? 'Closed' : (d.is_on_duty ? 'Online Now' : 'Available Today'),
        }));
        setDoctors(list);
      })
      .catch(() => setDoctors([]));
  }, [token]);

  /* fetch slots */
  React.useEffect(() => {
    if (!selectedDoctor) return;
    setLoading(true); setSlots([]); setSelectedSlot(null);
    fetch(`http://localhost:5000/api/appointments/slots?doctor=${selectedDoctor.id}&date=${selectedDate}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(data => { 
        const slotsArray = data.slots || data;
        setSlots(Array.isArray(slotsArray) ? slotsArray : []); 
        setLoading(false); 
      })
      .catch(() => { setSlots([]); setLoading(false); });
  }, [selectedDoctor, selectedDate, token]);

  const handleSelectDoctor = (doc) => { setSelectedDoctor(doc); setStep(2); };

  const handleBook = async () => {
    setLoading(true);
    try {
      const res = await fetch('http://localhost:5000/api/appointments/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          patient_id: user?.patient_id ?? user?.id,
          doctor_id:  selectedDoctor.id,
          date:       selectedDate,
          time:       selectedSlot,
          reason:     'Patient-initiated portal booking',
        }),
      });
      const result = await res.json();
      if (res.ok) { setBookingStatus(result); setStep(3); }
      else alert(result.error || 'Booking failed');
    } catch { /* silent */ }
    finally { setLoading(false); }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500">

      <div className="gw-grid-bg" />
      <div className="gw-glow" />

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-7 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
            <CalendarClock size={18} />
          </div>
          <div>
            <h1 className="text-[19px] font-bold tracking-tight leading-none mb-1 text-zinc-900 dark:text-zinc-50">
              Book Consultation
            </h1>
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
              Managed by Scheduler Agent · 02
            </p>
          </div>
        </div>

        {/* Step tabs */}
        <div className="flex items-center gap-1.5 p-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
          <StepTab number="1" label="Professional" active={step === 1} done={step > 1} onClick={() => setStep(1)} />
          <StepTab number="2" label="Date & Slot"  active={step === 2} done={step > 2} onClick={() => selectedDoctor && setStep(2)} />
          <StepTab number="3" label="Confirmed"    active={step === 3} done={false}    onClick={() => {}} />
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[12px] font-mono text-zinc-400 dark:text-zinc-600 -mt-4">
        <span>Portal</span>
        <ChevronRight size={12} />
        <span className="text-zinc-700 dark:text-zinc-300 font-semibold">Book Consultation</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/portal')}
          className="ml-auto h-7 rounded px-2 gap-1 text-[11px] font-mono text-zinc-400 dark:text-zinc-600 hover:text-emerald-500 hover:bg-emerald-500/10 transition-colors"
        >
          <ArrowLeft size={11} /> Back to Hub
        </Button>
      </div>

      {/* ── Steps ────────────────────────────────────────────────────────── */}
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
        {step === 1 && (
          <StepDoctors
            doctors={doctors}
            selectedDoctor={selectedDoctor}
            onSelect={handleSelectDoctor}
          />
        )}

        {step === 2 && selectedDoctor && (
          <StepSlots
            selectedDoctor={selectedDoctor}
            selectedDate={selectedDate}
            setSelectedDate={setSelectedDate}
            slots={slots}
            loading={loading}
            selectedSlot={selectedSlot}
            setSelectedSlot={setSelectedSlot}
            onBook={handleBook}
            user={user}
          />
        )}

        {step === 3 && (
          <StepConfirmation
            selectedDoctor={selectedDoctor}
            selectedDate={selectedDate}
            selectedSlot={selectedSlot}
            bookingStatus={bookingStatus}
            onNewBooking={() => {
              setStep(1); setSelectedDoctor(null);
              setSelectedSlot(null); setBookingStatus(null); setSlots([]);
            }}
            navigate={navigate}
          />
        )}
      </div>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-center gap-5 pt-4 border-t border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          <ShieldCheck size={11} />
          HIPAA Secure
        </div>
        <div className="h-3 w-px bg-zinc-200 dark:bg-zinc-800" />
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          <Sparkles size={11} />
          Scheduler Agent · 02
        </div>
        <div className="h-3 w-px bg-zinc-200 dark:bg-zinc-800" />
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          <Calendar size={11} />
          ICS Sync Enabled
        </div>
      </div>

    </div>
  );
}