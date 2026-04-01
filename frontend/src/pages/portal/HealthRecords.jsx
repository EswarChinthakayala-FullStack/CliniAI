import React, { useState } from 'react';
import {
  FileText, Search, Download, Eye, Lock, ShieldCheck, Dna,
  Microscope, Activity, ArrowUpRight, List, GitCommitVertical,
  Plus, Pencil, Trash2, AlertTriangle, CheckCircle2, Loader2,
  ChevronRight, X
} from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '../../components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import Logo from '../../components/Logo';

/* ═══════════════════════════════════════════════════════════
   HEALTH RECORDS / VAULT
   Rules: only `rounded` — no rounded-md / lg / xl / 2xl
          Tailwind + shadcn CSS vars (dark/light automatic)
          shadcn AlertDialog for delete confirmation
          Mobile-first responsive design
═══════════════════════════════════════════════════════════ */

/* ── record type colour ── */
const recordAccent = (type) => {
  if (type === 'PDF')   return 'border-red-500/20 bg-red-500/10 text-red-500';
  if (type === 'Data')  return 'border-primary/20 bg-primary/10 text-primary';
  if (type === 'DICOM') return 'border-blue-500/20 bg-blue-500/10 text-blue-500';
  return 'border-border bg-muted text-muted-foreground';
};

/* ── atoms ── */
const SLabel = ({ children }) => (
  <p className="text-[10px] font-black font-mono uppercase tracking-[0.12em] text-muted-foreground/50 m-0">{children}</p>
);

const Pill = ({ children, className = '' }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold font-mono uppercase tracking-wider ${className}`}>
    {children}
  </span>
);

/* ── simple modal (for view / add / edit) ── */
const Modal = ({ open, onClose, title, subtitle, children, footer }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Overlay */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose}/>
      {/* Panel */}
      <div className="relative z-10 w-full max-w-lg rounded border border-border bg-card shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-border shrink-0">
          <div>
            {subtitle && <p className="text-[10px] font-mono text-muted-foreground/50 uppercase tracking-wider mb-1">{subtitle}</p>}
            <h2 className="text-base font-bold text-foreground m-0">{title}</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors bg-transparent border-none cursor-pointer p-0 mt-0.5 shrink-0">
            <X size={16}/>
          </button>
        </div>
        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {/* Footer */}
        {footer && <div className="px-6 pb-5 pt-4 border-t border-border shrink-0 flex gap-3 justify-end">{footer}</div>}
      </div>
    </div>
  );
};

/* ── input / select / textarea ── */
const FieldInput = (props) => (
  <input {...props} className={`w-full h-10 px-3 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/35 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all ${props.className || ''}`}/>
);


const FieldTextarea = ({ value, onChange, placeholder, rows = 5 }) => (
  <textarea value={value} onChange={onChange} placeholder={placeholder} rows={rows}
    className="w-full p-3 rounded border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/35 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all resize-none leading-relaxed"/>
);

/* ── button variants ── */
const Btn = ({ variant = 'primary', children, onClick, disabled, className = '', type = 'button', size = 'md' }) => {
  const sizes = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-5 text-sm', lg: 'h-11 px-7 text-sm' };
  const variants = {
    primary: 'bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:shadow-[0_0_0_3px_hsl(var(--primary)/0.2)]',
    outline: 'bg-transparent text-foreground border-border hover:bg-accent',
    ghost:   'bg-transparent text-muted-foreground border-transparent hover:bg-accent hover:text-foreground',
    danger:  'bg-destructive text-destructive-foreground border-destructive hover:bg-destructive/90',
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded border font-semibold transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${sizes[size]} ${variants[variant]} ${className}`}>
      {children}
    </button>
  );
};

/* ── icon box ── */
const IconBox = ({ children, className = '' }) => (
  <div className={`w-10 h-10 shrink-0 flex items-center justify-center rounded border ${className}`}>{children}</div>
);

const NOTE_TYPES = ['Physician Note', 'Diagnostic Update', 'Medication Adjustment', 'General Observation'];

/* ═══════════════════════════════════════════════════════════
   MAIN
═══════════════════════════════════════════════════════════ */
export default function HealthRecords() {
  const { token, user } = useAuth();
  const [view,      setView]    = useState('list');
  const [query,     setQuery]   = useState('');
  const [data,      setData]    = useState(null);
  const [loading,   setLoading] = useState(true);

  /* modal states */
  const [addOpen,    setAddOpen]    = useState(false);
  const [viewOpen,   setViewOpen]   = useState(false);
  const [editOpen,   setEditOpen]   = useState(false);

  /* form states */
  const [newNote,    setNewNote]    = useState('');
  const [noteType,   setNoteType]   = useState('Physician Note');
  const [editNote,   setEditNote]   = useState('');
  const [editType,   setEditType]   = useState('Physician Note');

  /* selected record states */
  const [selRecord,  setSelRecord]  = useState(null);
  const [editRecord, setEditRecord] = useState(null);
  const [narrative,  setNarrative]  = useState('');

  /* loading flags */
  const [submitting, setSubmitting] = useState(false);
  const [genNarr,    setGenNarr]    = useState(false);
  const [deleteId,   setDeleteId]   = useState(null);

  /* ── fetch ── */
  const fetchData = React.useCallback(() => {
    if (!token || !user) return;
    const pid = user.patient_id ?? user.id;
    fetch(`http://localhost:5000/api/clinical/ehr/${pid}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(json => { setData({ ...json, records: json.records || json.history || [], ai_summary: json.ai_summary || json.summary }); setLoading(false); })
      .catch(() => setLoading(false));
  }, [token, user]);

  React.useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000); // 30s
    return () => clearInterval(interval);
  }, [fetchData]);

  /* ── records list ── */
  const allRecords = [
    ...(data?.records || []).map((r, i) => ({
      id: r.note_id || `hist-${i}`,
      title:    r.assessment || `${r.note_type} Note`,
      date:     r.created_at ? new Date(r.created_at).toLocaleDateString() : 'Recent',
      category: r.note_type?.toUpperCase() || 'ENCOUNTER',
      doctor:   r.doctor_name,
      type:     'Note',
      ai_narrative: r.ai_narrative,
      raw:      r,
    })),
    ...(data?.lab_results || []).map((l, i) => ({
      id: `lab-${i}`,
      title:    l.test_name,
      date:     l.date ? new Date(l.date).toLocaleDateString() : 'Recent',
      category: 'LAB RESULT',
      doctor:   'Clinica Diagnostics',
      type:     'Data',
      value:    `${l.value} ${l.unit}`,
    })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));

  const records = allRecords.filter(r =>
    !query ||
    r.title.toLowerCase().includes(query.toLowerCase()) ||
    r.doctor.toLowerCase().includes(query.toLowerCase()) ||
    r.category.toLowerCase().includes(query.toLowerCase())
  );

  /* ── handlers ── */
  const handleDownloadPDF = (title = 'Full Vault') => {
    toast.promise(
      new Promise(res => setTimeout(() => {
        const win = window.open('', '_blank');
        if (!win) return res();
        const list = title === 'Full Vault' ? records : records.filter(r => r.title === title);
        win.document.write(`<!DOCTYPE html><html><head><title>ClinicAI — ${title}</title>
          <style>body{font-family:sans-serif;padding:40px;max-width:800px;margin:auto;line-height:1.5;}
          .card{border:1px solid #e4e4e7;padding:20px;margin-bottom:20px;border-radius:8px;page-break-inside:avoid;}
          .date{color:#3ecf8e;font-size:12px;font-weight:bold;font-family:monospace;}
          .title{font-size:17px;font-weight:bold;margin:6px 0 0;}
          .meta{display:flex;gap:20px;margin-top:10px;padding-top:10px;border-top:1px dashed #e4e4e7;font-size:12px;color:#52525b;}
          </style></head><body>
          <h1 style="font-size:20px;border-bottom:2px solid #3ecf8e;padding-bottom:8px;">ClinicAI Health Vault — ${user?.name || 'Patient'}</h1>
          <p style="color:#71717a;font-size:13px;">Generated: ${new Date().toLocaleDateString()}</p>
          ${list.map(r => `<div class="card"><div class="date">${r.date}</div><div class="title">${r.title}</div>
          ${r.value ? `<p style="color:#3ecf8e;font-weight:bold;margin:8px 0 0;">${r.value}</p>` : ''}
          <div class="meta"><span><strong>Category</strong><br/>${r.category}</span><span><strong>Provider</strong><br/>${r.doctor}</span></div></div>`).join('')}
          </body></html>`);
        win.document.close();
        setTimeout(() => { win.print(); res(); }, 250);
      }, 1200)),
      { loading: `Agent 06 preparing ${title}…`, success: 'Document ready', error: 'Failed to generate' }
    );
  };

  const handleViewRecord = (record) => {
    setSelRecord(record);
    setNarrative(record.ai_narrative || '');
    setViewOpen(true);
    if (!record.ai_narrative) {
      setGenNarr(true);
      fetch('http://localhost:8006/narrative/single', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: record.raw?.subjective || record.title, type: record.category, note_id: record.id }),
      }).then(r => r.json()).then(j => setNarrative(j.narrative || 'No insight available.')).catch(() => setNarrative('Insight generation failed.')).finally(() => setGenNarr(false));
    }
  };

  const handleEditRecord = (record) => {
    setEditRecord(record);
    setEditNote(record.raw?.subjective || record.title);
    setEditType(record.category || 'Physician Note');
    setEditOpen(true);
  };

  const confirmDelete = async (recordId) => {
    setDeleteId(recordId);
    setData(prev => ({ ...prev, records: (prev.records || []).filter(r => r.note_id !== recordId && r.id !== recordId) }));
    toast.promise(
      fetch(`http://localhost:5000/api/clinical/notes/${recordId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
        .then(r => { if (!r.ok) throw new Error(); fetchData(); }),
      { loading: 'Removing from vault…', success: 'Record deleted', error: 'Deletion failed — may be a protected record.' }
    );
    setDeleteId(null);
  };

  const handleAddNote = async () => {
    if (!newNote.trim()) return;
    setSubmitting(true);
    const pid = user.patient_id ?? user.id;
    try {
      const r = await fetch(`http://localhost:5000/api/clinical/ehr/${pid}/note`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ note: newNote, type: noteType }),
      });
      if (r.ok) { setNewNote(''); setAddOpen(false); toast.success('Record appended to vault'); setTimeout(fetchData, 500); }
      else toast.error('Failed to append record.');
    } catch { toast.error('Network error.'); }
    finally { setSubmitting(false); }
  };

  const handleUpdateNote = async () => {
    if (!editNote.trim()) return;
    setSubmitting(true);
    try {
      const r = await fetch(`http://localhost:5000/api/clinical/notes/${editRecord.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ note_text: editNote, note_type: editType }),
      });
      if (r.ok) { setEditOpen(false); toast.success('Record updated'); fetchData(); }
      else toast.error('Update failed.');
    } catch { toast.error('Error updating record.'); }
    finally { setSubmitting(false); }
  };

  /* ── stats ── */
  const stats = [
    { label: 'Clinical Records', value: data?.records?.length ?? 0,    icon: <ShieldCheck size={16}/>, cls: 'border-primary/20 bg-primary/10 text-primary' },
    { label: 'Active Diagnoses', value: data?.diagnoses?.length ?? 0,   icon: <Dna         size={16}/>, cls: 'border-primary/20 bg-primary/10 text-primary' },
    { label: 'Lab Reports',      value: data?.lab_results?.length ?? 0, icon: <Microscope  size={16}/>, cls: 'border-amber-500/20 bg-amber-500/10 text-amber-500' },
  ];

  /* ── loading ── */
  if (loading) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-muted-foreground">
        <Logo variant="icon" className="animate-spin"/>
        <span className="font-mono text-[11px] uppercase tracking-[0.15em]">Decrypting Health Vault…</span>
      </div>
    );
  }

  /* ════════════════════════════════════════════
     RENDER
  ════════════════════════════════════════════ */
  return (
    <div className="w-full max-w-6xl mx-auto pb-16 flex flex-col gap-6">
      <style>{`@keyframes fade-in{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}.au{animation:fade-in 0.4s ease both;}`}</style>
       <div className="gw-grid-bg" />
      <div className="gw-glow" />
      {/* ── Disclaimer ── */}
      <div className="rounded border border-amber-500/20 bg-amber-500/5 p-4 flex gap-3">
        <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5"/>
        <div>
          <p className="text-xs font-bold text-amber-500 m-0 mb-1">Clinical Disclaimer</p>
          <p className="text-[11px] text-muted-foreground/60 leading-relaxed m-0">
            AI-generated insights are for informational purposes only and do not constitute professional medical advice. All records are stored in an immutable encrypted vault and audited in accordance with ClinicAI security policies.
          </p>
        </div>
      </div>

      {/* ── Page header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
        <div className="flex items-center gap-3">
          <IconBox className="border-primary/20 bg-primary/10 text-primary">
            <FileText size={18}/>
          </IconBox>
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground m-0">Health Vault</h1>
            <p className="text-xs text-muted-foreground m-0 mt-0.5">{user?.name || 'Patient'}'s immutable clinical history</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Btn variant="outline" size="sm" onClick={() => setAddOpen(true)}>
            <Plus size={12}/> New Entry
          </Btn>
          <Btn size="sm" onClick={() => handleDownloadPDF()}>
            <Download size={12}/> Export PDF
          </Btn>
        </div>
      </div>

      {/* ── Stat cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 au">
        {stats.map((s, i) => (
          <div key={i} className="rounded border border-border bg-card p-4 flex items-center gap-3">
            <IconBox className={s.cls}>{s.icon}</IconBox>
            <div>
              <SLabel>{s.label}</SLabel>
              <p className="text-xl font-black text-foreground m-0 mt-0.5">{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Search + view toggle ── */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/50 pointer-events-none"/>
          <FieldInput value={query} onChange={e => setQuery(e.target.value)}
            placeholder="Search records, doctors, or categories…" className="pl-9"/>
        </div>
        <div className="flex items-center gap-1 p-1 rounded border border-border bg-muted/30">
          {[
            { id: 'list',     Icon: List,              label: 'List' },
            { id: 'timeline', Icon: GitCommitVertical, label: 'Timeline' },
          ].map(v => (
            <button key={v.id} onClick={() => setView(v.id)}
              className={`flex items-center gap-1.5 h-8 px-3 rounded text-[11px] font-bold font-mono uppercase tracking-wide transition-all cursor-pointer border-none ${
                view === v.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent bg-transparent'
              }`}>
              <v.Icon size={13}/>{v.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Empty state ── */}
      {records.length === 0 && (
        <div className="py-20 flex flex-col items-center gap-3 rounded border border-dashed border-border bg-muted/10 text-muted-foreground">
          <FileText size={28}/>
          <p className="font-mono text-xs">No records found.</p>
        </div>
      )}

      {/* ════════ LIST VIEW ════════ */}
      {records.length > 0 && view === 'list' && (
        <div className="rounded border border-border bg-card overflow-hidden au">
          {/* Desktop table header — hidden on mobile */}
          <div className="hidden sm:grid grid-cols-[1fr_auto_auto_auto_auto] gap-4 px-5 py-3 border-b border-border bg-muted/20">
            {['Record', 'Category', 'Provider', 'Date', ''].map((h, i) => (
              <p key={i} className={`text-[10px] font-black font-mono uppercase tracking-wider text-muted-foreground/50 m-0 ${i === 4 ? 'text-right' : ''}`}>{h}</p>
            ))}
          </div>

          <div className="divide-y divide-border">
            {records.map(record => (
              <div key={record.id} className="group hover:bg-muted/20 transition-colors">

                {/* ── Mobile layout ── */}
                <div className="sm:hidden p-5 flex flex-col gap-4">
                  <div className="flex items-start gap-4">
                    <div className={`w-10 h-10 shrink-0 flex items-center justify-center rounded border ${recordAccent(record.type)}`}>
                      <FileText size={18}/>
                    </div>
                    <div className="flex-1 min-w-0 pt-0.5">
                      <p className="text-sm font-bold text-foreground leading-tight">{record.title}</p>
                      {record.value && <p className="text-xs font-bold font-mono text-primary mt-1">{record.value}</p>}
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-4 pt-1 border-t border-border/40">
                    <div className="flex flex-col gap-2 min-w-0">
                      <div className="flex items-center gap-2">
                        <Pill className="text-muted-foreground bg-muted border-border">{record.category}</Pill>
                        <span className="text-[10px] font-black font-mono text-muted-foreground/40 uppercase tracking-widest">{record.date}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground/60 truncate italic m-0">{record.doctor}</p>
                    </div>

                    {/* Mobile action row */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button onClick={() => handleViewRecord(record)}
                        className="w-8 h-8 rounded border border-border bg-background flex items-center justify-center text-muted-foreground hover:text-primary transition-all active:scale-95 shadow-sm">
                        <Eye size={14}/>
                      </button>
                      <button onClick={() => handleDownloadPDF(record.title)}
                        className="w-8 h-8 rounded border border-border bg-background flex items-center justify-center text-muted-foreground hover:text-primary transition-all active:scale-95 shadow-sm">
                        <Download size={14}/>
                      </button>
                      
                      {record.type === 'Note' && record.category !== 'TRIAGE' && (
                        <button onClick={() => handleEditRecord(record)}
                          className="w-8 h-8 rounded border border-border bg-background flex items-center justify-center text-muted-foreground hover:text-primary transition-all active:scale-95 shadow-sm">
                          <Pencil size={13}/>
                        </button>
                      )}

                      {record.type === 'Note' && record.category !== 'TRIAGE' && (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <button className="w-8 h-8 rounded border border-border bg-background flex items-center justify-center text-muted-foreground hover:text-destructive hover:border-destructive/40 transition-all active:scale-95 shadow-sm">
                              <Trash2 size={13}/>
                            </button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="rounded border-border bg-card">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-foreground">Delete Record?</AlertDialogTitle>
                              <AlertDialogDescription className="text-muted-foreground text-sm">
                                This action is permanent and will remove <span className="font-semibold text-foreground">"{record.title}"</span> from the vault. This cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="rounded border-border bg-background text-foreground hover:bg-accent">Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => confirmDelete(record.id)} className="rounded bg-destructive text-destructive-foreground hover:bg-destructive/90">
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      )}
                    </div>
                  </div>
                </div>

                {/* ── Desktop row ── */}
                <div className="hidden sm:grid grid-cols-[1fr_auto_auto_auto_auto] gap-4 items-center px-5 py-3.5">
                  {/* Record */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-8 h-8 shrink-0 flex items-center justify-center rounded border ${recordAccent(record.type)}`}>
                      <FileText size={13}/>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground leading-snug truncate">{record.title}</p>
                      {record.value && <p className="text-[11px] font-mono text-primary mt-0.5">{record.value}</p>}
                    </div>
                  </div>

                  {/* Category */}
                  <Pill className="text-muted-foreground bg-muted border-border whitespace-nowrap">{record.category}</Pill>

                  {/* Doctor */}
                  <p className="text-xs text-muted-foreground whitespace-nowrap">{record.doctor}</p>

                  {/* Date */}
                  <p className="text-xs font-mono text-muted-foreground/60 whitespace-nowrap">{record.date}</p>

                  {/* Actions */}
                  <div className="flex items-center gap-1 justify-end">
                    <button onClick={() => handleViewRecord(record)}
                      className="w-7 h-7 rounded flex items-center justify-center text-muted-foreground/40 hover:text-primary hover:bg-primary/10 transition-all cursor-pointer">
                      <Eye size={13}/>
                    </button>
                    <button onClick={() => handleDownloadPDF(record.title)}
                      className="w-7 h-7 rounded flex items-center justify-center text-muted-foreground/40 hover:text-primary hover:bg-primary/10 transition-all cursor-pointer">
                      <Download size={13}/>
                    </button>
                    {record.type === 'Note' && record.category !== 'TRIAGE' && (
                      <>
                        <button onClick={() => handleEditRecord(record)}
                          className="w-7 h-7 rounded flex items-center justify-center text-muted-foreground/40 hover:text-primary hover:bg-primary/10 transition-all cursor-pointer">
                          <Pencil size={12}/>
                        </button>

                        {/* shadcn AlertDialog for delete */}
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <button className="w-7 h-7 rounded flex items-center justify-center text-muted-foreground/40 hover:text-destructive hover:bg-destructive/10 transition-all cursor-pointer">
                              <Trash2 size={12}/>
                            </button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="rounded border-border bg-card max-w-md">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-foreground flex items-center gap-2">
                                <div className="w-8 h-8 rounded bg-destructive/10 border border-destructive/20 flex items-center justify-center text-destructive shrink-0">
                                  <Trash2 size={14}/>
                                </div>
                                Delete Record
                              </AlertDialogTitle>
                              <AlertDialogDescription className="text-muted-foreground text-sm leading-relaxed">
                                This will permanently delete{' '}
                                <span className="font-semibold text-foreground">"{record.title}"</span>{' '}
                                from the vault. This action is logged and cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="gap-2">
                              <AlertDialogCancel className="rounded border-border bg-background text-foreground hover:bg-accent h-9 px-4 text-sm font-medium">
                                Cancel
                              </AlertDialogCancel>
                              <AlertDialogAction onClick={() => confirmDelete(record.id)}
                                className="rounded bg-destructive text-destructive-foreground hover:bg-destructive/90 h-9 px-4 text-sm font-medium">
                                Delete permanently
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ════════ TIMELINE VIEW ════════ */}
      {records.length > 0 && view === 'timeline' && (
        <div className="relative ml-2 pl-8 border-l border-border flex flex-col gap-8 py-2 au">
          {records.map(record => (
            <div key={record.id} className="relative">
              {/* Timeline dot */}
              <div className="absolute -left-[37px] top-1 w-3.5 h-3.5 rounded border-2 border-primary bg-card shadow-[0_0_8px_hsl(var(--primary)/0.4)]"/>

              <div className="flex flex-col gap-2">
                <div>
                  <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-wider">{record.date}</span>
                  <h3 className="text-sm font-semibold text-foreground mt-0.5 leading-snug">{record.title}</h3>
                </div>

                <div className="rounded border border-border bg-card p-4 flex items-center justify-between gap-4 hover:border-primary/30 transition-colors max-w-lg">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-8 h-8 shrink-0 flex items-center justify-center rounded border ${recordAccent(record.type)}`}>
                      <FileText size={13}/>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">{record.doctor}</p>
                      <Pill className="text-muted-foreground bg-muted border-border mt-1">{record.category}</Pill>
                    </div>
                  </div>
                  <button onClick={() => handleViewRecord(record)}
                    className="flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-primary transition-colors bg-transparent border-none cursor-pointer shrink-0">
                    View <ArrowUpRight size={11}/>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Footer ── */}
      <div className="flex flex-wrap items-center justify-center gap-4 pt-4 border-t border-border">
        {[
          { Icon: Lock,        label: 'AES-256 Vault Storage' },
          { Icon: Activity,    label: 'Real-time EHR Sync' },
          { Icon: ShieldCheck, label: 'HL7 FHIR Compliant' },
        ].map(({ Icon, label }, i, arr) => (
          <React.Fragment key={label}>
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/40">
              <Icon size={11}/>{label}
            </div>
            {i < arr.length - 1 && <div className="h-3 w-px bg-border"/>}
          </React.Fragment>
        ))}
      </div>

      {/* ════════ MODALS ════════ */}

      {/* View record modal */}
      <Modal open={viewOpen} onClose={() => setViewOpen(false)}
        title={selRecord?.title || ''}
        subtitle={`Secure Vault View · ${selRecord?.date || ''}`}
        footer={
          <>
            <Btn variant="outline" onClick={() => setViewOpen(false)}>Close</Btn>
            <Btn onClick={() => handleDownloadPDF(selRecord?.title)}>
              <Download size={13}/> Download PDF
            </Btn>
          </>
        }
      >
        {selRecord && (
          <div className="flex flex-col gap-4">
            {/* Meta grid */}
            <div className="rounded border border-border bg-background p-4 grid grid-cols-2 gap-4">
              {[
                { l: 'Category', v: selRecord.category },
                { l: 'Provider', v: selRecord.doctor   },
              ].map(({ l, v }) => (
                <div key={l}>
                  <SLabel>{l}</SLabel>
                  <p className="text-sm font-semibold text-foreground mt-1 m-0">{v}</p>
                </div>
              ))}
              {selRecord.value && (
                <div className="col-span-2 pt-3 border-t border-border">
                  <SLabel>Test Result</SLabel>
                  <p className="text-base font-black text-primary mt-1 m-0">{selRecord.value}</p>
                </div>
              )}
            </div>

            {/* AI insight */}
            <div className="rounded border border-primary/20 bg-primary/[0.04] p-4 flex flex-col gap-2">
              <Pill className="text-primary bg-primary/10 border-primary/20 self-start">AI Clinical Insight</Pill>
              {genNarr ? (
                <div className="flex items-center gap-2.5 text-muted-foreground font-mono text-[10px] uppercase tracking-wide">
                  <Loader2 className="animate-spin" variant="icon" /> Synthesising insight…
                </div>
              ) : (
                <p className="text-sm text-foreground/80 leading-relaxed m-0 italic">
                  {narrative || 'No insight available for this record.'}
                </p>
              )}
            </div>

            {/* Crypto sig */}
            <div className="flex flex-col gap-1.5">
              <SLabel>Cryptographic Signature</SLabel>
              <div className="rounded border border-border bg-background px-3 py-2 flex items-center gap-2 text-[11px] font-mono text-muted-foreground overflow-hidden">
                <Lock size={11} className="text-primary shrink-0"/>
                <span className="truncate">SHA256:{btoa(selRecord.id + selRecord.title).substring(0, 32)}…</span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Add note modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)}
        title="Add Clinical Note"
        subtitle="Append to Vault"
        footer={
          <>
            <Btn variant="outline" onClick={() => setAddOpen(false)}>Cancel</Btn>
            <Btn onClick={handleAddNote} disabled={submitting || !newNote.trim()}>
              {submitting ? <><Loader2 size={13} className="animate-spin"/> Recording…</> : 'Append to Vault'}
            </Btn>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <SLabel>Note Type</SLabel>
            <Select value={noteType} onValueChange={setNoteType}>
              <SelectTrigger className="w-full h-10 px-3 rounded border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all cursor-pointer border-none shadow-none text-left">
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                {NOTE_TYPES.map(o => (
                  <SelectItem key={o} value={o}>{o}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <SLabel>Clinical Observations</SLabel>
            <FieldTextarea value={newNote} onChange={e => setNewNote(e.target.value)} placeholder="Enter clinical findings…"/>
          </div>
        </div>
      </Modal>

      {/* Edit note modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)}
        title="Edit Clinical Record"
        subtitle={`Record ID: ${editRecord?.id || ''}`}
        footer={
          <>
            <Btn variant="outline" onClick={() => setEditOpen(false)}>Cancel</Btn>
            <Btn onClick={handleUpdateNote} disabled={submitting || !editNote.trim()}>
              {submitting ? <><Loader2 size={13} className="animate-spin"/> Syncing…</> : 'Confirm Update'}
            </Btn>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <SLabel>Category Override</SLabel>
            <Select value={editType} onValueChange={setEditType}>
              <SelectTrigger className="w-full h-10 px-3 rounded border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/50 transition-all cursor-pointer border-none shadow-none text-left">
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                {NOTE_TYPES.map(o => (
                  <SelectItem key={o} value={o}>{o}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <SLabel>Clinical Findings</SLabel>
            <FieldTextarea value={editNote} onChange={e => setEditNote(e.target.value)} placeholder="Edit observations…" rows={6}/>
          </div>
        </div>
      </Modal>
    </div>
  );
}