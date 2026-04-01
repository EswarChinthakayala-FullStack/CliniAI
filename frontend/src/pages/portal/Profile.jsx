import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { format } from 'date-fns';
import { Calendar as CalendarComponent } from '../../components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "../../components/ui/alert-dialog";
import {
  User, Lock, Bell, ShieldCheck, Phone, Mail, Edit3,
  LogOut, CheckCircle2, Activity, Calendar as CalendarIcon,
  Loader2,
} from 'lucide-react';
import Logo from '../../components/Logo';

/* ═══════════════════════════════════════════════════════════
   PROFILE / SETTINGS
   Rules: only `rounded`, Tailwind + shadcn CSS vars
   Responsive: mobile-first, single column → 2-col on sm+
═══════════════════════════════════════════════════════════ */

/* ── atoms ── */
const FLabel = ({ children }) => (
  <label className="text-[10px] font-black font-mono uppercase tracking-[0.12em] text-muted-foreground/50">
    {children}
  </label>
);

const FInput = ({ icon: Icon, ...props }) => (
  <div className="relative">
    {Icon && <Icon size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/40 pointer-events-none"/>}
    <input
      {...props}
      className={cn(
        'w-full h-10 rounded border border-border bg-background text-sm text-foreground',
        'placeholder:text-muted-foreground/35',
        'focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50',
        'transition-all duration-150',
        Icon ? 'pl-9 pr-4' : 'px-3',
        props.className,
      )}
    />
  </div>
);

const SectionLabel = ({ children }) => (
  <p className="text-[10px] font-black font-mono uppercase tracking-[0.12em] text-muted-foreground/50 m-0">{children}</p>
);

/* ── Section card ── */
const Section = ({ icon: Icon, title, desc, children, footer }) => (
  <div className="rounded border border-border bg-card overflow-hidden">
    {/* Header */}
    <div className="flex items-start gap-3 px-5 py-4 border-b border-border bg-muted/10">
      <div className="w-8 h-8 rounded border border-primary/20 bg-primary/10 text-primary flex items-center justify-center shrink-0">
        <Icon size={14}/>
      </div>
      <div>
        <p className="text-sm font-bold text-foreground m-0 leading-tight">{title}</p>
        {desc && <p className="text-xs text-muted-foreground m-0 mt-0.5">{desc}</p>}
      </div>
    </div>
    {/* Body */}
    <div className="px-5 py-5">{children}</div>
    {/* Footer */}
    {footer && (
      <div className="px-5 py-4 border-t border-border bg-muted/10 flex justify-end">
        {footer}
      </div>
    )}
  </div>
);

/* ── Toggle switch ── */
const Toggle = ({ on, onToggle }) => (
  <button
    type="button"
    onClick={onToggle}
    aria-pressed={on}
    className={cn(
      'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded border-2 transition-all duration-200',
      on ? 'bg-primary border-primary' : 'bg-border border-border',
    )}
  >
    <span className={cn(
      'h-3 w-3 rounded bg-white shadow-sm transition-transform duration-200',
      on ? 'translate-x-4' : 'translate-x-0.5',
    )}/>
  </button>
);

/* ── Primary / Outline / Ghost button ── */
const Btn = ({ variant = 'primary', children, onClick, disabled, type = 'button', className = '', size = 'md' }) => {
  const s = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-5 text-sm', lg: 'h-11 px-7 text-sm' };
  const v = {
    primary: 'bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:shadow-[0_0_0_3px_hsl(var(--primary)/0.2)]',
    outline: 'bg-transparent text-foreground border-border hover:bg-accent hover:border-primary/30',
    ghost:   'bg-transparent text-muted-foreground border-transparent hover:bg-accent hover:text-foreground',
    danger:  'bg-transparent text-destructive border-destructive/30 hover:bg-destructive/10',
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded border font-semibold transition-all duration-150',
        'cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
        s[size], v[variant], className,
      )}>
      {children}
    </button>
  );
};

/* ═══════════════════════════════════════════════════════════
   PAGE
═══════════════════════════════════════════════════════════ */
export default function Profile() {
  const { token, logout } = useAuth();
  const [profile,  setProfile]  = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [passwords, setPasswords] = useState({ current: '', next: '' });
  const [isPasswordUpdating, setIsPasswordUpdating] = useState(false);

  React.useEffect(() => {
    if (!token) return;
    fetch('http://localhost:5000/api/patients/profile', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(data => {
        if (data.error) {
           toast.error(data.error);
        } else {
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
           // Scrub artifacts injected natively by Python SQLite reading literal BLOB texts
           setProfile({
               email: data.email || '',
               first_name: cleanString(data.first_name),
               last_name: cleanString(data.last_name),
               dob: cleanString(data.dob),
               blood_group: cleanString(data.blood_group),
               gender: cleanString(data.gender) || 'unknown',
               height: cleanString(data.height),
               weight: cleanString(data.weight),
               phone: cleanString(data.phone),
               language_pref: cleanString(data.language_pref) || 'en',
           });
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [token]);

  const togglePref = (key) => {
    if (!profile) return;
    setProfile(p => ({ ...p, preferences: { ...p.preferences, [key]: !p.preferences?.[key] } }));
  };

  const handleSave = async () => {
    if (!profile) return;
    setIsSaving(true);
    try {
      const r = await fetch('http://localhost:5000/api/patients/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(profile),
      });
      r.ok ? toast.success('Profile updated') : toast.error('Failed to sync profile');
    } catch { toast.error('Network error'); }
    finally { setIsSaving(false); }
  };

  const handleChangePassword = async () => {
    if (!passwords.current || !passwords.next) {
      toast.error('Please fill both password fields');
      return;
    }
    setIsPasswordUpdating(true);
    try {
      const r = await fetch('http://localhost:5000/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          current_password: passwords.current,
          new_password: passwords.next
        }),
      });
      const data = await r.json();
      if (r.ok) {
        toast.success('Password updated successfully');
        setPasswords({ current: '', next: '' });
      } else {
        toast.error(data.error || 'Failed to update password');
      }
    } catch { toast.error('Network error'); }
    finally { setIsPasswordUpdating(false); }
  };

  const handleDeleteAccount = async () => {
    try {
      const r = await fetch('http://localhost:5000/api/patients/delete-account', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.ok) {
        toast.success('Account purged from vault');
        logout();
      } else {
        toast.error('Failed to delete account');
      }
    } catch { toast.error('Network error'); }
  };

  /* ── Loading ── */
  if (loading) return (
    <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-muted-foreground">
      <Logo className='animate-spin' variant="icon"/>
      <p className="font-mono text-[10px] uppercase tracking-widest">Decrypting Profile…</p>
    </div>
  );

  if (!profile) return null;

  const initials = `${profile.first_name?.[0] ?? ''}${profile.last_name?.[0] ?? ''}`.toUpperCase();

  return (
    <div className="w-full max-w-6xl mx-auto pb-16 flex flex-col gap-6">
      <style>{`@keyframes fade-in{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}.au{animation:fade-in 0.4s ease both;}`}</style>
        <div className="gw-grid-bg" />
      <div className="gw-glow" />
      {/* ── Page header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-5 border-b border-border au">
        <div className="flex items-center gap-4">
          {/* Avatar */}
          <div className="relative group cursor-pointer shrink-0">
            <div className="w-14 h-14 rounded border-2 border-primary/25 bg-primary/10 text-primary flex items-center justify-center text-lg font-black select-none">
              {initials}
            </div>
            {/* Edit overlay */}
            <div className="absolute inset-0 rounded border-2 border-primary/40 flex items-center justify-center bg-background/70 opacity-0 group-hover:opacity-100 transition-opacity">
              <Edit3 size={14} className="text-primary"/>
            </div>
          </div>

          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground m-0 leading-tight">
              {profile.first_name || ""} {profile.last_name || ""}
            </h1>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground m-0 mt-1">
              <Mail size={11}/> {profile.email}
            </p>
          </div>
        </div>

        {/* Sign out */}
        <Btn variant="danger" size="sm" onClick={logout} className="self-start sm:self-auto">
          <LogOut size={13}/> Sign Out
        </Btn>
      </div>

      {/* ════════ Personal Information ════════ */}
      <div className="au">
        <Section
          icon={User}
          title="Personal Information"
          desc="Maintain your clinical record identity."
          footer={
            <Btn onClick={handleSave} disabled={isSaving}>
              {isSaving
                ? <><Loader2 size={13} className="animate-spin"/> Syncing…</>
                : <><CheckCircle2 size={13}/> Save Changes</>
              }
            </Btn>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

            {/* First name */}
            <div className="flex flex-col gap-1.5">
              <FLabel>First Name</FLabel>
              <FInput value={profile.first_name} onChange={e => setProfile({ ...profile, first_name: e.target.value })}/>
            </div>

            {/* Last name */}
            <div className="flex flex-col gap-1.5">
              <FLabel>Last Name</FLabel>
              <FInput value={profile.last_name} onChange={e => setProfile({ ...profile, last_name: e.target.value })}/>
            </div>

            {/* Email (read-only) */}
            <div className="flex flex-col gap-1.5">
              <FLabel>Email Address</FLabel>
              <FInput icon={Mail} value={profile.email} readOnly
                className="opacity-60 cursor-not-allowed bg-muted/30"/>
            </div>

            {/* Phone */}
            <div className="flex flex-col gap-1.5">
              <FLabel>Contact Phone</FLabel>
              <FInput icon={Phone} value={profile.phone || ''}
                onChange={e => setProfile({ ...profile, phone: e.target.value })}
                placeholder="+1 (555) 000-0000"/>
            </div>

            {/* Date of Birth */}
            <div className="flex flex-col gap-1.5">
              <FLabel>Date of Birth</FLabel>
              <Popover>
                <PopoverTrigger asChild>
                  <button className={cn(
                    'w-full h-10 rounded border border-border bg-background px-3 text-sm text-left',
                    'flex items-center gap-2 hover:border-primary/50 hover:bg-accent transition-all cursor-pointer',
                    !profile.dob && 'text-muted-foreground/40',
                  )}>
                    <CalendarIcon size={13} className="text-muted-foreground/50 shrink-0"/>
                    {profile.dob ? format(new Date(profile.dob), 'dd MMM yyyy') : 'Pick a date'}
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 rounded border border-border bg-card" align="start">
                  <CalendarComponent
                    mode="single"
                    captionLayout="dropdown"
                    startMonth={new Date(1900, 0)}
                    endMonth={new Date()}
                    selected={profile.dob ? new Date(profile.dob) : undefined}
                    onSelect={date => { if (date) setProfile({ ...profile, dob: format(date, 'yyyy-MM-dd') }); }}
                    disabled={date => date > new Date() || date < new Date('1900-01-01')}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>

            {/* Blood type */}
            <div className="flex flex-col gap-1.5">
              <FLabel>Blood Type</FLabel>
              <div className="grid grid-cols-4 gap-1.5">
                {['O+', 'A+', 'B+', 'AB+'].map(t => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setProfile({ ...profile, blood_group: t })}
                    className={cn(
                      'h-10 rounded border text-xs font-bold font-mono transition-all duration-150 cursor-pointer',
                      profile.blood_group === t
                        ? 'bg-primary text-primary-foreground border-primary shadow-[0_0_0_2px_hsl(var(--primary)/0.2)]'
                        : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-primary hover:bg-primary/8',
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Gender */}
            <div className="flex flex-col gap-1.5">
              <FLabel>Gender</FLabel>
              <div className="grid grid-cols-4 gap-1.5">
                {['male', 'female', 'other', 'unknown'].map(g => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setProfile({ ...profile, gender: g })}
                    className={cn(
                      'h-10 rounded border text-xs font-bold font-mono transition-all duration-150 cursor-pointer capitalize',
                      profile.gender === g
                        ? 'bg-primary text-primary-foreground border-primary shadow-[0_0_0_2px_hsl(var(--primary)/0.2)]'
                        : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-primary hover:bg-primary/8',
                    )}
                  >
                    {g === 'unknown' ? 'Unk' : g}
                  </button>
                ))}
              </div>
            </div>

            {/* Height & Weight */}
            <div className="grid grid-cols-2 gap-4 col-span-1 md:col-span-2">
              <div className="flex flex-col gap-1.5">
                <FLabel>Height</FLabel>
                <FInput 
                  value={profile.height || ''} 
                  onChange={e => setProfile({ ...profile, height: e.target.value })}
                  placeholder="e.g. 175 cm"/>
              </div>
              <div className="flex flex-col gap-1.5">
                <FLabel>Weight</FLabel>
                <FInput 
                  value={profile.weight || ''} 
                  onChange={e => setProfile({ ...profile, weight: e.target.value })}
                  placeholder="e.g. 70 kg"/>
              </div>
            </div>

          </div>
        </Section>
      </div>

      {/* ════════ Security ════════ */}
      <div className="au">
        <Section icon={Lock} title="Password & Security" desc="Manage your authentication credentials.">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <FLabel>Current Password</FLabel>
              <FInput type="password" placeholder="••••••••" icon={Lock}
                value={passwords.current}
                onChange={e => setPasswords({ ...passwords, current: e.target.value })}/>
            </div>
            <div className="flex flex-col gap-1.5">
              <FLabel>New Password</FLabel>
              <FInput type="password" placeholder="••••••••" icon={Lock}
                value={passwords.next}
                onChange={e => setPasswords({ ...passwords, next: e.target.value })}/>
            </div>
          </div>

          {/* Security status strip */}
          <div className="mt-4 rounded border border-border bg-muted/20 px-4 py-3 flex flex-wrap items-center gap-4">
            {[
              { Icon: ShieldCheck, label: 'End-to-end encrypted',   cls: 'text-primary' },
              { Icon: Activity,    label: 'Session audited',         cls: 'text-primary' },
            ].map(({ Icon, label, cls }) => (
              <div key={label} className="flex items-center gap-2 text-xs text-muted-foreground">
                <Icon size={12} className={cls}/>{label}
              </div>
            ))}
            <div className="ml-auto">
              <Btn size="sm" variant="outline" onClick={handleChangePassword} disabled={isPasswordUpdating}>
                {isPasswordUpdating ? 'Updating...' : 'Update Password'}
              </Btn>
            </div>
          </div>
        </Section>
      </div>

      {/* ════════ Notification Preferences ════════ */}
      <div className="au">
        <Section
          icon={Bell}
          title="Notification Preferences"
          desc="Choose how we keep you informed about your care."
        >
          <div className="flex flex-col divide-y divide-border">
            {[
              { key: 'health_updates', label: 'Health Record Updates', desc: 'Alert when Agent-06 processes new clinical documents.' },
              { key: 'appointments',   label: 'Appointment Reminders', desc: 'Secure alerts via SMS and email for upcoming slots.' },
              { key: 'medication',     label: 'Medication Adherence',  desc: 'Gentle nudges from Agent-07 if you miss a dose.' },
            ].map(({ key, label, desc }) => (
              <div key={key} className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground m-0 leading-tight">{label}</p>
                  <p className="text-xs text-muted-foreground m-0 mt-0.5 leading-relaxed">{desc}</p>
                </div>
                <Toggle on={!!profile.preferences?.[key]} onToggle={() => togglePref(key)}/>
              </div>
            ))}
          </div>
        </Section>
      </div>

      {/* ════════ Danger Zone ════════ */}
      <div className="au">
        <div className="rounded border border-destructive/20 bg-destructive/5 overflow-hidden">
          <div className="px-5 py-4 border-b border-destructive/15 flex items-center gap-3">
            <div className="w-8 h-8 rounded border border-destructive/25 bg-destructive/10 text-destructive flex items-center justify-center shrink-0">
              <ShieldCheck size={14}/>
            </div>
            <div>
              <p className="text-sm font-bold text-foreground m-0">Danger Zone</p>
              <p className="text-xs text-muted-foreground m-0 mt-0.5">Irreversible actions — proceed with caution.</p>
            </div>
          </div>
          <div className="px-5 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-foreground m-0">Delete Account</p>
              <p className="text-xs text-muted-foreground m-0 mt-0.5">
                Permanently removes your account and all associated health records from the ClinicAI vault.
                This action cannot be undone.
              </p>
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Btn variant="danger" size="sm" className="shrink-0 self-start sm:self-auto">
                  Delete Account
                </Btn>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogMedia className="bg-destructive/10 text-destructive">
                    <ShieldCheck size={16}/>
                  </AlertDialogMedia>
                  <AlertDialogTitle>Irreversible Action</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete your account and all associated health records from the ClinicAI vault. 
                    This action is final and cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDeleteAccount} className="bg-destructive hover:bg-destructive/90 text-destructive-foreground">
                    Delete Permanently
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </div>

      {/* ── Footer ── */}
      <div className="flex flex-wrap items-center justify-center gap-4 pt-4 border-t border-border au">
        {['GDPR Data Portability', 'CCPA Privacy Protected', 'HIPAA Compliant'].map((label, i, arr) => (
          <React.Fragment key={label}>
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground/35">
              {label}
            </span>
            {i < arr.length - 1 && <div className="h-3 w-px bg-border hidden sm:block"/>}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}