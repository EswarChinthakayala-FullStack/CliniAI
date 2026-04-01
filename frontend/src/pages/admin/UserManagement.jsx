import React, { useState, useEffect } from 'react';
import {
  Users, Search, UserPlus, MoreVertical, ShieldCheck, ShieldAlert,
  Mail, Calendar, Settings2, Lock, Unlock, Loader2,
  Fingerprint, Binary, Bot, CheckCircle2, X,
} from 'lucide-react';
import Logo from '../../components/Logo';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger, DropdownMenuSeparator,
} from '../../components/ui/dropdown-menu';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '../../components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../../components/ui/select';
import { toast } from 'sonner';

/* ═══════════════════════════════════════════════════════════
   USER MANAGEMENT / DIRECTORY AUTHORIZATION
   Supabase theme · dark/light auto · only `rounded`
   Mobile: user cards | Desktop: full table
═══════════════════════════════════════════════════════════ */

/* ── Role config ── */
const ROLE = {
  admin:       { cls: 'text-destructive bg-destructive/10 border-destructive/20',  label: 'Administrator' },
  doctor:      { cls: 'text-primary bg-primary/10 border-primary/20',              label: 'Medical Doctor' },
  nurse:       { cls: 'text-blue-500 bg-blue-500/10 border-blue-500/20',           label: 'Clinical Staff' },
  patient:     { cls: 'text-muted-foreground bg-muted border-border',               label: 'Patient Node'  },
  radiologist: { cls: 'text-violet-500 bg-violet-500/10 border-violet-500/20',     label: 'Radiologist'   },
  dentist:     { cls: 'text-amber-500 bg-amber-500/10 border-amber-500/20',        label: 'Dentist'       },
};
const roleCfg = (r) => ROLE[r] ?? { cls: 'text-muted-foreground bg-muted border-border', label: r };

const ROLE_FILTERS = ['all', 'admin', 'doctor', 'nurse', 'patient'];

/* ── Atoms ── */
const SLabel = ({ children, className = '' }) => (
  <p className={`text-[10px] font-black font-mono uppercase tracking-[0.12em] text-muted-foreground/50 m-0 ${className}`}>{children}</p>
);

const Pill = ({ children, className = '' }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold font-mono uppercase tracking-wider ${className}`}>
    {children}
  </span>
);

const IconBox = ({ children, className = '' }) => (
  <div className={`w-10 h-10 shrink-0 flex items-center justify-center rounded border ${className}`}>{children}</div>
);

const Btn = ({ variant = 'primary', size = 'md', children, onClick, disabled, type = 'button', className = '' }) => {
  const s = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-5 text-sm', lg: 'h-11 px-6 text-sm' };
  const v = {
    primary: 'bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:shadow-[0_0_0_3px_hsl(var(--primary)/0.2)]',
    outline: 'bg-transparent text-foreground border-border hover:bg-accent hover:border-primary/30',
    ghost:   'bg-transparent text-muted-foreground border-transparent hover:bg-accent hover:text-foreground',
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded border font-semibold transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${s[size]} ${v[variant]} ${className}`}>
      {children}
    </button>
  );
};

const FInput = ({ label, ...props }) => (
  <div className="flex flex-col gap-1.5">
    {label && <SLabel>{label}</SLabel>}
    <input {...props} className="w-full h-10 px-3 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all"/>
  </div>
);

/* ── Security level bar ── */
const SecurityBar = ({ level }) => (
  <div className="flex items-center gap-1.5">
    <div className="flex items-center gap-0.5">
      {[1,2,3,4,5].map(l => (
        <div key={l} className={`h-1.5 w-4 rounded transition-all ${l <= level ? 'bg-primary' : 'bg-border'}`}/>
      ))}
    </div>
    <span className="text-[10px] font-black font-mono text-primary">SC-{String(level).padStart(2,'0')}</span>
  </div>
);

/* ════════════════════════════════════════════════════════════
   MOBILE USER CARD
════════════════════════════════════════════════════════════ */
const UserCard = ({ user, onToggle }) => {
  const rc = roleCfg(user.role);
  return (
    <div className="rounded border border-border bg-card hover:border-primary/25 transition-all p-4 flex gap-3 group">
      <div className="w-10 h-10 rounded border border-border bg-muted flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:border-primary/30 group-hover:bg-primary/8 transition-all shrink-0">
        <Bot size={16}/>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <div className="min-w-0">
            <p className="text-sm font-bold text-foreground m-0 truncate leading-tight">{user.name}</p>
            <p className="text-[10px] font-mono text-muted-foreground/60 m-0 mt-0.5 flex items-center gap-1 truncate">
              <Mail size={9}/>{user.email}
            </p>
          </div>
          {/* Mobile dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="w-7 h-7 rounded border border-border flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary/30 transition-all cursor-pointer shrink-0">
                <MoreVertical size={13}/>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded border-border bg-card p-1 shadow-lg">
              <DropdownMenuItem className="text-xs font-medium h-8 rounded cursor-pointer gap-2">
                <Settings2 size={12}/> Modify IAM Profile
              </DropdownMenuItem>
              <DropdownMenuItem className="text-xs font-medium h-8 rounded cursor-pointer gap-2">
                <ShieldCheck size={12}/> Security Log Dump
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-border my-1"/>
              <DropdownMenuItem onClick={() => onToggle(user.id)}
                className={`text-xs font-medium h-8 rounded cursor-pointer gap-2 ${user.status === 'active' ? 'text-destructive focus:text-destructive' : 'text-primary focus:text-primary'}`}>
                {user.status === 'active' ? <><Lock size={12}/> Revoke Access</> : <><Unlock size={12}/> Restore Access</>}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-1">
          <Pill className={rc.cls}>{rc.label}</Pill>
          <div className="flex items-center gap-1">
            <span className={`w-1.5 h-1.5 rounded ${user.status === 'active' ? 'bg-primary' : 'bg-destructive'}`}/>
            <span className="text-[10px] font-mono font-bold text-muted-foreground/60 uppercase">{user.status}</span>
          </div>
        </div>

        <div className="mt-2">
          <SecurityBar level={user.securityLevel}/>
        </div>
      </div>
    </div>
  );
};

/* ════════════════════════════════════════════════════════════
   MAIN
════════════════════════════════════════════════════════════ */
export default function UserManagement() {
  const [users,     setUsers]     = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState('');
  const [roleFilter,setRoleFilter]= useState('all');
  const [showModal, setShowModal] = useState(false);
  const [prov,      setProv]      = useState(false);
  const [newUser,   setNewUser]   = useState({ email: '', role: 'nurse', firstName: '', lastName: '' });

  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

  const fetchUsers = async () => {
    try {
      const r = await fetch(`${apiBase}/api/admin/users`);
      if (r.ok) { const d = await r.json(); setUsers(d); }
    } catch { /* silent */ }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchUsers(); }, []);

  const handleProvision = async () => {
    if (!newUser.email || !newUser.role) { toast.error('Required fields missing'); return; }
    setProv(true);
    try {
      const r = await fetch(`${apiBase}/api/admin/users/provision`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newUser),
      });
      if (r.ok) {
        toast.success('Identity provisioned');
        setShowModal(false);
        setNewUser({ email: '', role: 'nurse', firstName: '', lastName: '' });
        fetchUsers();
      } else toast.error('Provisioning failed');
    } catch { toast.error('Network error'); }
    finally { setProv(false); }
  };

  const toggleStatus = async (id) => {
    try {
      const r = await fetch(`${apiBase}/api/admin/users/${id}/status`, { method: 'PUT' });
      if (r.ok) { toast.success('Account status updated'); fetchUsers(); }
    } catch { toast.error('Network error'); }
  };

  const filtered = users.filter(u => {
    const q = search.toLowerCase();
    return (
      (roleFilter === 'all' || u.role === roleFilter) &&
      (u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q))
    );
  });

  /* Loading */
  if (loading) return (
    <div className="h-[70vh] flex flex-col items-center justify-center gap-4 text-muted-foreground">
      <Logo className="animate-spin" variant="icon" />
      <span className="font-mono text-[10px] uppercase tracking-widest">Synchronising Identity Directory…</span>
    </div>
  );

  return (
    <div className="w-full max-w-6xl mx-auto pb-16 flex flex-col gap-6 au">
      <style>{`@keyframes fade-in{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}.au{animation:fade-in 0.4s ease both;}`}</style>
     
      <div className="gw-grid-bg" />
      <div className="gw-glow" />
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
        <div className="flex items-center gap-3">
          <IconBox className="border-primary/20 bg-primary/10 text-primary">
            <Fingerprint size={18}/>
          </IconBox>
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground m-0">Directory Authorization</h1>
            <p className="text-xs text-muted-foreground m-0 mt-0.5 font-mono">
              Platform IAM Controller · Keycloak Provisioning
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Search */}
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/50 pointer-events-none"/>
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Find directory object…"
              className="h-9 w-full sm:w-52 pl-9 pr-4 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all"/>
          </div>

          <Btn size="sm" onClick={() => setShowModal(true)}>
            <UserPlus size={13}/> Provision User
          </Btn>
        </div>
      </div>

      {/* ── Role filter tabs ── */}
      <div className="flex items-center gap-1 p-1 rounded border border-border bg-muted/30 w-full sm:w-fit overflow-x-auto">
        {ROLE_FILTERS.map(r => (
          <button key={r} onClick={() => setRoleFilter(r)}
            className={[
              'px-4 h-7 rounded text-[10px] font-bold font-mono uppercase tracking-wide transition-all cursor-pointer border-none whitespace-nowrap shrink-0',
              roleFilter === r ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-accent bg-transparent',
            ].join(' ')}>
            {r}
          </button>
        ))}
      </div>

      {/* ── Empty state ── */}
      {filtered.length === 0 && (
        <div className="py-20 flex flex-col items-center gap-3 rounded border border-dashed border-border bg-muted/10 text-muted-foreground/30">
          <Users size={26}/>
          <p className="text-xs font-mono uppercase tracking-widest">No users match this filter.</p>
        </div>
      )}

      {/* ════ MOBILE — user cards (md hidden) ════ */}
      {filtered.length > 0 && (
        <div className="flex flex-col gap-2 md:hidden">
          {filtered.map(u => <UserCard key={u.id} user={u} onToggle={toggleStatus}/>)}
        </div>
      )}

      {/* ════ DESKTOP — table (hidden on mobile) ════ */}
      {filtered.length > 0 && (
        <div className="hidden md:block rounded border border-border bg-card overflow-hidden">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-muted/10">
                {['Identity Entity', 'Role / Status', 'Clearance', 'Created', ''].map((h, i) => (
                  <th key={i} className={`px-5 py-3 text-[10px] font-black font-mono uppercase tracking-wider text-muted-foreground/45 ${i === 4 ? 'text-right' : ''}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map(user => {
                const rc = roleCfg(user.role);
                return (
                  <tr key={user.id} className="group hover:bg-muted/10 transition-colors">
                    {/* Identity */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded border border-border bg-muted flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:border-primary/30 group-hover:bg-primary/8 transition-all shrink-0">
                          <Bot size={14}/>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-foreground m-0 leading-tight">{user.name}</p>
                          <p className="text-[10px] font-mono text-muted-foreground/60 m-0 mt-0.5 flex items-center gap-1">
                            <Mail size={9}/>{user.email}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Role + status */}
                    <td className="px-5 py-4">
                      <div className="flex flex-col gap-1.5">
                        <Pill className={rc.cls}>{rc.label}</Pill>
                        <div className="flex items-center gap-1.5">
                          <span className={`w-1.5 h-1.5 rounded ${user.status === 'active' ? 'bg-primary' : 'bg-destructive'}`}/>
                          <span className="text-[9px] font-mono font-bold text-muted-foreground/60 uppercase">{user.status}</span>
                        </div>
                      </div>
                    </td>

                    {/* Security clearance */}
                    <td className="px-5 py-4">
                      <SecurityBar level={user.securityLevel}/>
                    </td>

                    {/* Created */}
                    <td className="px-5 py-4">
                      <span className="text-xs font-mono text-muted-foreground/60 flex items-center gap-1.5">
                        <Calendar size={10}/>{user.createdAt}
                      </span>
                    </td>

                    {/* Actions dropdown */}
                    <td className="px-5 py-4 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button className="w-7 h-7 rounded border border-border flex items-center justify-center text-muted-foreground/30 opacity-0 group-hover:opacity-100 hover:text-primary hover:border-primary/30 hover:bg-primary/8 transition-all cursor-pointer ml-auto">
                            <MoreVertical size={13}/>
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52 rounded border-border bg-card p-1 shadow-lg">
                          <div className="px-3 py-2 text-[9px] font-black font-mono uppercase tracking-wider text-muted-foreground/40 border-b border-border mb-1">
                            Identity Protocols
                          </div>
                          <DropdownMenuItem
                            onClick={() => toast.info(`Modify profile for ${user.email}`)}
                            className="text-xs font-medium h-8 rounded cursor-pointer gap-2">
                            <Settings2 size={12}/> Modify IAM Profile
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => toast.info(`Assembling log shards for ${user.email}`)}
                            className="text-xs font-medium h-8 rounded cursor-pointer gap-2">
                            <ShieldCheck size={12}/> Security Log Dump
                          </DropdownMenuItem>
                          <DropdownMenuSeparator className="bg-border my-1"/>
                          <DropdownMenuItem
                            onClick={() => toggleStatus(user.id)}
                            className={`text-xs font-medium h-8 rounded cursor-pointer gap-2 ${
                              user.status === 'active' ? 'text-destructive focus:text-destructive' : 'text-primary focus:text-primary'
                            }`}>
                            {user.status === 'active'
                              ? <><Lock size={12}/> Revoke System Access</>
                              : <><Unlock size={12}/> Restore Entity Uplink</>
                            }
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Footer ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
        <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
          <Loader2 size={9} className="animate-spin text-primary/60"/> Syncing with Keycloak Hub
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary/50">
          <Binary size={9}/> ISO 27001 Identity Governance
        </div>
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
          Shard: IAM-CENTRAL-01
        </span>
      </div>

      {/* ════════ PROVISION DIALOG ════════ */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="rounded border-border bg-card max-w-md w-full p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-6 pt-5 pb-4 border-b border-border bg-muted/10">
            <div className="flex items-center gap-3">
              <IconBox className="border-primary/20 bg-primary/10 text-primary w-9 h-9 shrink-0">
                <UserPlus size={15}/>
              </IconBox>
              <div>
                <DialogTitle className="text-sm font-bold text-foreground m-0 leading-tight">New Directory Object</DialogTitle>
                <p className="text-[11px] text-muted-foreground m-0 mt-0.5">Provision a new identity to the IAM cluster</p>
              </div>
            </div>
          </DialogHeader>

          <div className="px-6 py-5 flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <FInput label="First Name" placeholder="John"
                value={newUser.firstName} onChange={e => setNewUser(p => ({ ...p, firstName: e.target.value }))}/>
              <FInput label="Last Name" placeholder="Doe"
                value={newUser.lastName} onChange={e => setNewUser(p => ({ ...p, lastName: e.target.value }))}/>
            </div>
            <FInput label="Email Address *" type="email" placeholder="user@clinic.ai" required
              value={newUser.email} onChange={e => setNewUser(p => ({ ...p, email: e.target.value }))}/>
            <div className="flex flex-col gap-1.5">
              <SLabel>Security Role Profile *</SLabel>
              <Select value={newUser.role} onValueChange={v => setNewUser(p => ({ ...p, role: v }))}>
                <SelectTrigger className="h-10 rounded border-border bg-background text-sm">
                  <SelectValue placeholder="Select role"/>
                </SelectTrigger>
                <SelectContent className="rounded border-border bg-card">
                  {['doctor', 'nurse', 'admin', 'radiologist', 'dentist'].map(r => (
                    <SelectItem key={r} value={r} className="text-sm focus:bg-primary/10 focus:text-primary capitalize">
                      {roleCfg(r).label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="px-6 pb-5 pt-4 border-t border-border bg-muted/10 flex items-center justify-end gap-2">
            <Btn variant="ghost" onClick={() => setShowModal(false)}>Cancel</Btn>
            <Btn onClick={handleProvision} disabled={prov}>
              {prov ? <><Loader2 size={13} className="animate-spin"/> Provisioning…</> : 'Finalize Provisioning'}
            </Btn>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}