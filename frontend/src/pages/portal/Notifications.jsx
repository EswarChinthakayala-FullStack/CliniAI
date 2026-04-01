import React, { useState, useEffect } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { toast } from 'sonner';
import {
  Bell, Calendar, ShieldCheck, Check, Trash2,
  CheckCircle2, Activity, AlertTriangle, Mail, Loader2,
} from 'lucide-react';
import Logo from '../../components/Logo';

/* ═══════════════════════════════════════════════════════════
   NOTIFICATIONS
   Rules: only `rounded`, Tailwind + shadcn CSS vars
   Mobile-first: action buttons always visible on mobile,
                 hover-reveal on desktop
═══════════════════════════════════════════════════════════ */

/* ── Category config (Tailwind classes only) ── */
const CATEGORY = {
  Calendar: {
    Icon: Calendar,
    accent:  'border-blue-500/20 bg-blue-500/10 text-blue-500',
    pill:    'text-blue-500 bg-blue-500/10 border-blue-500/20',
    dot:     'bg-blue-500',
  },
  Health: {
    Icon: Activity,
    accent:  'border-primary/20 bg-primary/10 text-primary',
    pill:    'text-primary bg-primary/10 border-primary/20',
    dot:     'bg-primary',
  },
  System: {
    Icon: ShieldCheck,
    accent:  'border-violet-500/20 bg-violet-500/10 text-violet-500',
    pill:    'text-violet-500 bg-violet-500/10 border-violet-500/20',
    dot:     'bg-violet-500',
  },
  Pharmacy: {
    Icon: AlertTriangle,
    accent:  'border-amber-500/20 bg-amber-500/10 text-amber-500',
    pill:    'text-amber-500 bg-amber-500/10 border-amber-500/20',
    dot:     'bg-amber-500',
  },
};

const PRIORITY = {
  High:   'text-red-500 bg-red-500/10 border-red-500/20',
  Medium: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
  Low:    'text-muted-foreground bg-muted border-border',
};

/* ── Shared atoms ── */
const Pill = ({ children, className = '' }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold font-mono uppercase tracking-wider ${className}`}>
    {children}
  </span>
);

/* ── Icon action button ── */
const ActionBtn = ({ onClick, title, icon: Icon, hoverCls, loading: busy }) => (
  <button
    onClick={onClick}
    title={title}
    disabled={busy}
    className={`w-8 h-8 rounded border border-border flex items-center justify-center text-muted-foreground transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed bg-background ${hoverCls}`}
  >
    {busy ? <Loader2 size={12} className="animate-spin"/> : <Icon size={13}/>}
  </button>
);

/* ═══════════════════════════════════════════════════════════
   NOTIFICATION CARD
═══════════════════════════════════════════════════════════ */
const NotifCard = ({ notif, onMarkRead, onDismiss }) => {
  const cat = CATEGORY[notif.category] ?? CATEGORY.System;
  const [markBusy,    setMarkBusy]    = useState(false);
  const [dismissBusy, setDismissBusy] = useState(false);

  const handleMark = async () => {
    setMarkBusy(true);
    await onMarkRead(notif.id);
    setMarkBusy(false);
  };

  const handleDismiss = async () => {
    setDismissBusy(true);
    await onDismiss(notif.id);
    setDismissBusy(false);
  };

  const timeStr = notif.created_at
    ? formatDistanceToNow(new Date(notif.created_at), { addSuffix: true })
    : 'just now';

  return (
    <div className={[
      'group rounded border transition-all duration-200',
      !notif.isRead
        ? 'border-border bg-card hover:border-primary/30 hover:shadow-[0_0_0_1px_hsl(var(--primary)/0.08)]'
        : 'border-border/50 bg-muted/20 opacity-60 hover:opacity-100 hover:border-border',
    ].join(' ')}>

      {/* Unread accent line */}
      {!notif.isRead && <div className="h-0.5 w-full bg-primary rounded-t"/>}

      <div className="flex gap-3 p-4">

        {/* Category icon box */}
        <div className={`w-9 h-9 shrink-0 flex items-center justify-center rounded border mt-0.5 ${cat.accent}`}>
          <cat.Icon size={15}/>
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 flex flex-col gap-2">

          {/* Title row */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {!notif.isRead && (
                <span className={`w-1.5 h-1.5 rounded shrink-0 ${cat.dot}`}
                  style={{ animation: 'ping-dot 1.6s ease-in-out infinite' }}/>
              )}
              <p className={`text-sm font-semibold leading-tight truncate ${!notif.isRead ? 'text-foreground' : 'text-muted-foreground'}`}>
                {notif.title}
              </p>
            </div>
            <span className="text-[10px] font-mono text-muted-foreground/50 shrink-0 mt-0.5">{timeStr}</span>
          </div>

          {/* Description */}
          <p className="text-xs text-muted-foreground leading-relaxed">{notif.desc}</p>

          {/* Footer: pills + action buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Category + priority pills */}
            <Pill className="text-muted-foreground bg-muted border-border">{notif.category}</Pill>
            {notif.priority && (
              <Pill className={PRIORITY[notif.priority] || PRIORITY.Low}>{notif.priority}</Pill>
            )}

            {/* Action buttons
                Mobile: always visible (no opacity trick)
                Desktop: fade in on group-hover */}
            <div className={[
              'flex items-center gap-1.5 ml-auto',
              /* always visible on mobile (< md), hover-reveal on desktop */
              'opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity duration-150',
            ].join(' ')}>
              {!notif.isRead && (
                <ActionBtn
                  onClick={handleMark}
                  title="Mark as read"
                  icon={Check}
                  loading={markBusy}
                  hoverCls="hover:text-primary hover:bg-primary/10 hover:border-primary/30"
                />
              )}
              <ActionBtn
                onClick={handleDismiss}
                title="Dismiss"
                icon={Trash2}
                loading={dismissBusy}
                hoverCls="hover:text-destructive hover:bg-destructive/10 hover:border-destructive/30"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════
   MAIN PAGE
═══════════════════════════════════════════════════════════ */
export default function Notifications() {
  const { token }          = useAuth();
  const { refreshCount }   = useNotifications();
  const [notifications, setNotifications] = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [markingAll,    setMarkingAll]    = useState(false);

  const fetchNotifications = async () => {
    try {
      const r = await fetch('http://localhost:5000/api/portal/notifications', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.ok) setNotifications(await r.json());
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (token) fetchNotifications(); }, [token]);

  const markAllRead = async () => {
    setMarkingAll(true);
    try {
      const r = await fetch('http://localhost:5000/api/portal/notifications/read-all', {
        method: 'PUT', headers: { Authorization: `Bearer ${token}` },
      });
      if (r.ok) {
        setNotifications(n => n.map(x => ({ ...x, isRead: true })));
        refreshCount();
        toast.success('All caught up!');
      }
    } catch { toast.error('Failed to sync'); }
    finally { setMarkingAll(false); }
  };

  const markOne = async (id) => {
    const r = await fetch(`http://localhost:5000/api/portal/notifications/${id}/read`, {
      method: 'PUT', headers: { Authorization: `Bearer ${token}` },
    });
    if (r.ok) {
      setNotifications(n => n.map(x => x.id === id ? { ...x, isRead: true } : x));
      refreshCount();
    } else toast.error('Failed to update');
  };

  const dismiss = async (id) => {
    const tid = toast.loading('Dismissing…');
    const r = await fetch(`http://localhost:5000/api/portal/notifications/${id}`, {
      method: 'DELETE', headers: { Authorization: `Bearer ${token}` },
    });
    if (r.ok) {
      setNotifications(n => n.filter(x => x.id !== id));
      refreshCount();
      toast.success('Dismissed', { id: tid });
    } else toast.error('Error', { id: tid });
  };

  const unread = notifications.filter(n => !n.isRead).length;

  /* Grouped: unread first, then read */
  const unreadItems = notifications.filter(n => !n.isRead);
  const readItems   = notifications.filter(n =>  n.isRead);

  /* ── Loading ── */
  if (loading) return (
    <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-muted-foreground">
     <Logo className='animate-spin' variant="icon"/>
      <p className="font-mono text-[10px] uppercase tracking-widest">Polling Health Feed…</p>
    </div>
  );

  return (
    <div className="w-full max-w-6xl mx-auto pb-16 flex flex-col gap-6">
      <style>{`
        @keyframes ping-dot { 0%,100%{transform:scale(1);opacity:.65;} 50%{transform:scale(2.2);opacity:0;} }
        @keyframes fade-in  { from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);} }
        .au { animation: fade-in 0.4s ease both; }
      `}</style>
      <div className="gw-grid-bg" />
      <div className="gw-glow" />

      {/* ── Page header ── */}
      <div className="flex items-center justify-between gap-4 pb-5 border-b border-border">
        <div className="flex items-center gap-3">
          {/* Bell with unread badge */}
          <div className="relative">
            <div className="w-10 h-10 flex items-center justify-center rounded border border-border bg-card text-muted-foreground">
              <Bell size={18}/>
            </div>
            {unread > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded bg-destructive border-2 border-background flex items-center justify-center text-[9px] font-black text-destructive-foreground font-mono">
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </div>
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground m-0">Notifications</h1>
            <p className="text-xs text-muted-foreground m-0 mt-0.5">
              Clinical activity and care team messages
              {unread > 0 && <span className="ml-2 text-primary font-semibold">{unread} unread</span>}
            </p>
          </div>
        </div>

        {/* Mark all read */}
        <button
          onClick={markAllRead}
          disabled={unread === 0 || markingAll}
          className="flex items-center gap-1.5 h-9 px-4 rounded border border-border bg-background text-xs font-semibold text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/8 transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
        >
          {markingAll
            ? <><Loader2 size={12} className="animate-spin"/> Marking…</>
            : <><CheckCircle2 size={13}/> Mark all read</>
          }
        </button>
      </div>

      {/* ── Empty state ── */}
      {notifications.length === 0 && (
        <div className="py-20 flex flex-col items-center gap-3 rounded border border-dashed border-border bg-muted/10 text-muted-foreground au">
          <Bell size={28}/>
          <p className="font-mono text-xs">No notifications.</p>
        </div>
      )}

      {/* ── Unread group ── */}
      {unreadItems.length > 0 && (
        <div className="flex flex-col gap-3 au">
          <div className="flex items-center gap-2">
            <p className="text-[10px] font-black font-mono uppercase tracking-[0.12em] text-muted-foreground/50">
              Unread · {unreadItems.length}
            </p>
            <div className="flex-1 h-px bg-border"/>
          </div>
          {unreadItems.map(n => (
            <NotifCard key={n.id} notif={n} onMarkRead={markOne} onDismiss={dismiss}/>
          ))}
        </div>
      )}

      {/* ── Read group ── */}
      {readItems.length > 0 && (
        <div className="flex flex-col gap-3 au">
          <div className="flex items-center gap-2">
            <p className="text-[10px] font-black font-mono uppercase tracking-[0.12em] text-muted-foreground/50">
              Earlier · {readItems.length}
            </p>
            <div className="flex-1 h-px bg-border"/>
          </div>
          {readItems.map(n => (
            <NotifCard key={n.id} notif={n} onMarkRead={markOne} onDismiss={dismiss}/>
          ))}
        </div>
      )}

      {/* ── Footer ── */}
      {notifications.length > 0 && (
        <div className="flex flex-col items-center gap-2 pt-4 border-t border-border">
          <div className="w-9 h-9 flex items-center justify-center rounded border border-border bg-card text-muted-foreground/40">
            <Mail size={15}/>
          </div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground/35 text-center">
            All clinical alerts are synced with your primary email
          </p>
        </div>
      )}
    </div>
  );
}