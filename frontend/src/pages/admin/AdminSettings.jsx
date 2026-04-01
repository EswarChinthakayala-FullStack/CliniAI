import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Switch } from "../../components/ui/switch";
import Logo from '../../components/Logo';
import { toast } from 'sonner';
import {
    Settings, Save, ShieldCheck, Key, Zap, Bell, Globe, Smartphone, Loader2, Binary, Activity, Terminal, Fingerprint, Eye, EyeOff, ChevronRight
} from 'lucide-react';

const AdminSettings = () => {
    const [loading, setLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [showApiKey, setShowApiKey] = useState(false);
    const [settings, setSettings] = useState({
        institute_name: '',
        regional_domain: '',
        contact_email: '',
        ehr_hook: '',
        orchestration_key: '',
        webhook_url: '',
        client_id: '',
        fed_training: false,
        pred_triage: false,
        audit_sentinel: false,
        external_access: false,
        sms_gateway: false,
        sms_phone: ''
    });

    const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

    useEffect(() => {
        fetchSettings();
    }, []);

    const fetchSettings = async () => {
        try {
            const resp = await fetch(`${apiBase}/api/admin/settings`);
            const data = await resp.json();
            if (resp.ok) {
                // Convert string booleans back to real booleans
                const parsed = {};
                Object.keys(data).forEach(k => {
                    if (['fed_training', 'pred_triage', 'audit_sentinel', 'external_access', 'sms_gateway'].includes(k)) {
                        parsed[k] = data[k] === 'true';
                    } else {
                        parsed[k] = data[k];
                    }
                });
                setSettings(parsed);
            } else {
                throw new Error(data.error || "Sync error");
            }
        } catch (err) {
            toast.error(`Kernel sync failed: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            const resp = await fetch(`${apiBase}/api/admin/settings`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(settings)
            });
            if (resp.ok) {
                toast.success("Platform Kernel synchronized successfully.");
            } else {
                const data = await resp.json();
                throw new Error(data.error || "Sync failed");
            }
        } catch (err) {
            toast.error(`Cluster sync failed: ${err.message}`);
        } finally {
            setIsSaving(false);
        }
    };

    const updateField = (key, val) => {
        setSettings(prev => ({ ...prev, [key]: val }));
    };

    if (loading) return (
        <div className="h-[70vh] flex flex-col items-center justify-center gap-6 animate-in fade-in duration-500">
            <Logo className="animate-spin" variant="icon" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground animate-pulse">
                Fetching Core Configuration...
            </span>
        </div>
    );

    return (
        <div className="max-w-7xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500 relative">
            <div className="gw-grid-bg" />
      <div className="gw-glow" />
           
            {/* ── Page Header ─────────────────────────────────────────────── */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-7 border-b border-border relative z-10">
                <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded border border-primary/20 bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/10">
                        <Binary size={24} />
                    </div>
                    <div>
                        <h1 className="text-[22px] font-bold tracking-tight leading-none mb-1.5 text-foreground uppercase">
                            Platform Kernel Settings
                        </h1>
                        <p className="font-mono text-[10px] font-bold tracking-[0.1em] text-muted-foreground uppercase flex items-center gap-2">
                             Core Systems Configuration &middot; MediAgents v4.2
                        </p>
                    </div>
                </div>

                <Button
                    onClick={handleSave}
                    disabled={isSaving}
                    className={`h-10 rounded font-bold px-8 gap-2 transition-all shadow-xl shadow-primary/10 border-none ${isSaving ? 'bg-muted text-muted-foreground' : 'bg-primary hover:bg-primary/90 text-primary-foreground'}`}
                >
                    {isSaving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                    {isSaving ? "Finalizing Sync..." : "Save Alterations"}
                </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 relative z-10">
                {/* ── Left Column: Topology & Orchestration ───────────────── */}
                <div className="lg:col-span-2 space-y-8">
                    
                    {/* Institutional Topology */}
                    <Card className="rounded border border-border bg-card shadow-none overflow-hidden">
                        <CardHeader className="px-6 py-5 border-b border-border bg-muted/20 flex flex-row items-center justify-between">
                            <CardTitle className="text-[12px] font-bold uppercase tracking-widest flex items-center gap-2.5">
                                <Globe className="text-primary" size={15} />
                                Institutional Topology
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-8 space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                                {[
                                    { label: 'Institute Name', key: 'institute_name' },
                                    { label: 'Regional Domain', key: 'regional_domain' },
                                    { label: 'Contact Node (Email)', key: 'contact_email' },
                                    { label: 'EHR Provider Hook', key: 'ehr_hook' }
                                ].map((field) => (
                                    <div key={field.key} className="space-y-2">
                                        <label className="font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-muted-foreground leading-none">
                                            {field.label}
                                        </label>
                                        <Input 
                                            value={settings[field.key] || ''} 
                                            onChange={(e) => updateField(field.key, e.target.value)}
                                            className="h-10 text-[13px] font-medium border-border bg-background focus-visible:ring-primary/30 rounded" 
                                        />
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>

                    {/* Integrated Manifest */}
                    <Card className="rounded border border-border bg-card shadow-none overflow-hidden">
                        <CardHeader className="px-6 py-5 border-b border-border bg-muted/20">
                             <CardTitle className="text-[12px] font-bold uppercase tracking-widest flex items-center gap-2.5">
                                <Key className="text-primary" size={15} />
                                Secure API Manifest
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-8 space-y-8">
                            <div className="p-5 rounded border border-primary/20 bg-primary/[0.03] space-y-5 relative overflow-hidden group">
                                <div className="absolute top-0 right-0 p-3 opacity-5 group-hover:rotate-12 transition-transform duration-500"><Terminal size={64} className="text-primary" /></div>
                                <div className="flex justify-between items-center relative z-10">
                                    <div>
                                        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-primary mb-1">Master Orchestration Key</p>
                                        <p className="text-[12px] text-muted-foreground font-medium italic">Used for cluster-wide agent authentication</p>
                                    </div>
                                    <Button variant="ghost" size="icon" onClick={() => setShowApiKey(!showApiKey)} className="h-8 w-8 text-primary">
                                        {showApiKey ? <EyeOff size={16} /> : <Eye size={16} />}
                                    </Button>
                                </div>
                                <div className="flex gap-2 relative z-10">
                                    <Input
                                        type={showApiKey ? 'text' : 'password'}
                                        readOnly
                                        value={settings.orchestration_key || ''}
                                        className="h-10 font-mono text-xs bg-background border-border rounded flex-1 focus-visible:ring-0 shadow-none"
                                    />
                                    <Button variant="outline" className="h-10 px-4 border-border bg-background hover:border-primary/30 transition-colors rounded">
                                        <Save size={15} className="text-muted-foreground" />
                                    </Button>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                                {[
                                    { label: 'Webhook Endpoint', key: 'webhook_url' },
                                    { label: 'Integration Client ID', key: 'client_id' }
                                ].map((field) => (
                                    <div key={field.key} className="space-y-2">
                                        <label className="font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-muted-foreground leading-none">
                                            {field.label}
                                        </label>
                                        <Input 
                                            value={settings[field.key] || ''} 
                                            onChange={(e) => updateField(field.key, e.target.value)}
                                            className="h-10 text-[13px] font-medium border-border bg-background focus-visible:ring-primary/30 rounded" 
                                        />
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* ── Right Column: Modules & Preferences ─────────────────── */}
                <div className="space-y-8 flex flex-col">
                    
                    {/* Functional Modules */}
                    <Card className="rounded border border-border bg-muted/5 shadow-none overflow-hidden relative">
                        <div className="h-1 bg-primary shrink-0" />
                        <CardHeader className="p-6">
                            <CardTitle className="text-[12px] font-bold uppercase tracking-widest flex items-center gap-2.5">
                                <Zap className="text-primary" size={15} /> Functional Modules
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-6 px-6 pb-8">
                            {[
                                { label: 'Federated Training', key: 'fed_training', desc: 'Allow model weight updates via edge nodes' },
                                { label: 'Predictive Triage', key: 'pred_triage', desc: 'Enable Agent 02 autonomous scheduling' },
                                { label: 'Audit Sentinel', key: 'audit_sentinel', desc: 'Enable real-time event hash-chaining' },
                                { label: 'External API Access', key: 'external_access', desc: 'Allow third-party JWT-signed requests' },
                            ].map((f) => (
                                <div key={f.key} className="flex items-start justify-between gap-4 p-3 rounded border border-transparent hover:border-border hover:bg-card transition-all">
                                    <div className="space-y-1">
                                        <p className="text-[13px] font-bold text-foreground leading-none mb-1.5">{f.label}</p>
                                        <p className="text-[11px] text-muted-foreground font-medium italic leading-relaxed">{f.desc}</p>
                                    </div>
                                    <Switch 
                                        checked={settings[f.key]} 
                                        onCheckedChange={(val) => updateField(f.key, val)}
                                        className="data-[state=checked]:bg-primary" 
                                    />
                                </div>
                            ))}
                        </CardContent>
                    </Card>

                    {/* Alerts Configuration */}
                    <Card className="rounded border border-border bg-card shadow-none overflow-hidden">
                        <CardHeader className="px-5 py-4 border-b border-border">
                             <CardTitle className="text-[11px] font-bold uppercase tracking-widest flex items-center gap-2.5 text-orange-500">
                                <Bell size={14} /> System Alerts Pulse
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-6 space-y-4">
                            <div className="p-4 rounded border border-orange-500/10 bg-orange-500/[0.03] space-y-4">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 text-orange-600 dark:text-orange-400">
                                        <Smartphone size={16} />
                                        <span className="font-mono text-[10px] font-bold uppercase tracking-widest">Global SMS Gateway</span>
                                    </div>
                                    <Switch 
                                        checked={settings.sms_gateway} 
                                        onCheckedChange={(val) => updateField('sms_gateway', val)}
                                        className="data-[state=checked]:bg-orange-500" 
                                    />
                                </div>
                                <Input 
                                    value={settings.sms_phone || ''} 
                                    onChange={(e) => updateField('sms_phone', e.target.value)}
                                    className="h-9 bg-background border-border rounded text-xs font-mono" 
                                />
                            </div>
                            <Button variant="ghost" className="w-full h-10 border border-border text-[10px] font-bold uppercase tracking-widest gap-2 text-muted-foreground hover:text-primary hover:bg-primary/5 transition-all">
                                <Activity size={14} /> Test Core Notification pipeline
                            </Button>
                        </CardContent>
                    </Card>

                    {/* Security Hardening */}
                    <Card className="rounded border border-primary/20 bg-primary/[0.04] p-6 shadow-none mt-auto">
                        <div className="flex items-center gap-3 mb-4 text-primary">
                            <ShieldCheck size={20} />
                            <h4 className="text-[11px] font-bold uppercase tracking-widest leading-none">Hardened Kernel Security</h4>
                        </div>
                        <p className="text-[12px] text-muted-foreground font-medium italic leading-relaxed mb-6">
                            Multi-Factor Authentication is enforced for all cluster entities. Primary IP whitelist persistent on orchestration subnet.
                        </p>
                        <Button className="w-full h-10 bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-[11px] uppercase tracking-widest rounded shadow-xl shadow-primary/10 transition-colors border-none">
                            Configure Subnet ACL Matrix
                        </Button>
                    </Card>
                </div>
            </div>

            {/* ── System Footer ── */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-border font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground/30">
                <div className="flex items-center gap-3">
                    <Fingerprint size={12} />
                    <span>Identity: MASTER-ADMIN-01</span>
                </div>
                <div className="flex items-center gap-2 text-primary/60 font-black">
                     <Binary size={12} /> Encrypted State Sync Active
                </div>
                <span>Uptime: 214d 14h 22m</span>
            </div>
        </div>
    );
};

export default AdminSettings;
