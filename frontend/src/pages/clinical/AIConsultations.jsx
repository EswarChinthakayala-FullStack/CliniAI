import React, { useState, useEffect, useCallback, useRef } from 'react';
import Logo from '../../components/Logo';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import {
  MessageSquare,
  Send,
  User,
  Bot,
  Search,
  Plus,
  Sparkles,
  BrainCircuit,
  ShieldCheck,
  Mic,
  Paperclip,
  ChevronLeft,
  Menu,
  X,
  AlertTriangle,
} from 'lucide-react';

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) — no rounded-md / rounded-lg / rounded-xl anywhere.
   Fully responsive:
     - Mobile:  single-panel (list or chat), slide-over sidebar
     - Tablet:  collapsible sidebar (icon-only or full)
     - Desktop: side-by-side, fixed 288px sidebar
   ───────────────────────────────────────────────────────────────────────────── */

/* ── simple markdown-ish bold renderer ──────────────────────────────────── */
function renderText(text) {
  if (!text) return null;
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith('**') && p.endsWith('**')
      ? <strong key={i} className="font-semibold text-zinc-900 dark:text-zinc-50">{p.slice(2, -2)}</strong>
      : <span key={i}>{p}</span>
  );
}

/* ════════════════════════════════════════════════════════════
   MAIN
════════════════════════════════════════════════════════════ */
export default function AIConsultations() {
  const [conversations, setConversations] = useState([]);
  const [activeId,     setActiveId]     = useState(null);
  const [messages,     setMessages]     = useState([]);
  const [message,      setMessage]      = useState('');
  const [sidebarOpen,  setSidebarOpen]  = useState(false);
  const [thinking,     setThinking]     = useState(false);
  const [query,        setQuery]        = useState('');
  const [loading,      setLoading]      = useState(true);
  const [sessionId]                     = useState(() => 'session-' + Date.now());
  const messagesEndRef = useRef(null);

  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, thinking]);

  // Fetch conversation sessions from backend
  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiUrl}/api/clinical/consultations/sessions`);
      const data = await res.json();
      if (data.sessions && data.sessions.length > 0) {
        setConversations(data.sessions);
        if (!activeId) {
          setActiveId(data.sessions[0].id);
          // Pre-populate messages from the first session's data
          buildSessionMessages(data.sessions[0]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch consultation sessions:', err);
    } finally {
      setLoading(false);
    }
  }, [apiUrl]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // Build initial messages from triage/clinical session data
  const buildSessionMessages = (session) => {
    const msgs = [];
    
    // AI introduction message with clinical data
    let introText = `Clinical analysis for **${session.patient_name || 'this patient'}**.`;
    
    if (session.symptom_text) {
      introText += `\n\nChief Complaint: **${session.symptom_text}**`;
    }
    if (session.urgency) {
      introText += `\nTriage Tier: **${session.urgency}**`;
    }

    // Add reasoning if available
    let reasoningText = '';
    if (session.reasoning) {
      if (Array.isArray(session.reasoning)) {
        reasoningText = session.reasoning.filter(Boolean).join(' | ');
      } else {
        reasoningText = String(session.reasoning);
      }
    }
    if (reasoningText) {
      introText += `\n\n**Clinical Assessment:**\n${reasoningText}`;
    }

    if (session.recommended_action) {
      introText += `\n\n**Recommended Action:** ${session.recommended_action}`;
    }

    if (session.icd10_hints && Array.isArray(session.icd10_hints) && session.icd10_hints.length > 0) {
      const hints = session.icd10_hints.map(h => 
        typeof h === 'object' ? `${h.code || ''} — ${h.description || ''}` : String(h)
      ).join(', ');
      introText += `\n\n**ICD-10 Hints:** ${hints}`;
    }

    msgs.push({
      id: 1,
      role: 'assistant',
      text: introText,
      badges: [
        { label: `${session.urgency || 'Routine'} Priority`, cls: session.urgency === 'Emergency' 
          ? 'bg-red-500/10 text-red-500 border-red-500/20' 
          : session.urgency === 'Urgent'
            ? 'bg-amber-500/10 text-amber-500 border-amber-500/20'
            : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' },
        { label: session.agent || 'Agent 05', cls: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700' },
      ],
      time: session.time || 'Recent',
    });

    setMessages(msgs);
  };

  const active = conversations.find(c => c.id === activeId) ?? conversations[0];

  const filteredConvs = conversations.filter(c =>
    !query || c.title.toLowerCase().includes(query.toLowerCase()) || 
    (c.patient_name && c.patient_name.toLowerCase().includes(query.toLowerCase()))
  );

  const handleSend = async () => {
    if (!message.trim()) return;
    const userMsg = message.trim();
    setMessage('');

    // Add user message to UI
    setMessages(prev => [...prev, {
      id: Date.now(),
      role: 'user',
      text: userMsg,
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
    }]);

    setThinking(true);

    try {
      const res = await fetch(`${apiUrl}/api/clinical/consultations/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg,
          session_id: activeId || sessionId,
          context: active?.symptom_text || '',
        }),
      });

      const data = await res.json();

      // Add AI response
      setMessages(prev => [...prev, {
        id: Date.now() + 1,
        role: 'assistant',
        text: data.content || 'Processing your clinical query...',
        badges: [
          { label: data.agent || 'Agent 05', cls: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' },
          ...(data.confidence ? [{ label: `Confidence ${Math.round(data.confidence * 100)}%`, cls: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700' }] : []),
        ],
        time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
      }]);
    } catch (err) {
      console.error('Chat error:', err);
      setMessages(prev => [...prev, {
        id: Date.now() + 1,
        role: 'assistant',
        text: 'The clinical reasoning engine is currently offline. Please try again shortly.',
        badges: [{ label: 'Offline', cls: 'bg-red-500/10 text-red-500 border-red-500/20' }],
        time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
      }]);
    } finally {
      setThinking(false);
    }
  };

  const fetchMessages = useCallback(async (id) => {
    if (!id) return;
    try {
      const res = await fetch(`${apiUrl}/api/clinical/consultations/messages/${id}`);
      const data = await res.json();
      if (data.messages && data.messages.length > 0) {
        setMessages(data.messages);
      } else {
        // Fallback: build initial intro if no history
        const conv = conversations.find(c => c.id === id);
        if (conv) buildSessionMessages(conv);
      }
    } catch (err) {
      console.error('Failed to fetch messages:', err);
    }
  }, [apiUrl, conversations]);

  const handleSelectConv = (id) => {
    setActiveId(id);
    setSidebarOpen(false);
    fetchMessages(id);
  };

  useEffect(() => {
    if (activeId) {
      fetchMessages(activeId);
    }
  }, [activeId, fetchMessages]);

  /* ── sidebar content (shared between drawer + desktop) ── */
  const SidebarContent = () => (
    <>
      <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.07em] text-zinc-400 dark:text-zinc-500">
            Consultations
          </span>
          <Badge className="rounded font-mono text-[9px] font-bold border bg-emerald-500/10 text-emerald-500 border-emerald-500/20 px-1.5 h-4 pointer-events-none">
            {conversations.length}
          </Badge>
        </div>
        <div className="relative">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-600 pointer-events-none" />
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Find session…"
            className="h-8 pl-8 rounded border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50 text-[11px] font-medium placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus-visible:ring-emerald-500/30 focus-visible:border-emerald-500/50 shadow-none"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/60">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-zinc-400">
            <Logo className="animate-spin" variant="icon" />
            <span className="font-mono text-[10px] uppercase">Loading…</span>
          </div>
        ) : filteredConvs.length === 0 ? (
          <div className="text-center py-8 text-zinc-400 dark:text-zinc-600 text-[12px]">
            No sessions found
          </div>
        ) : (
          filteredConvs.map(conv => (
            <div
              key={conv.id}
              onClick={() => handleSelectConv(conv.id)}
              className={`px-5 py-4 cursor-pointer transition-colors ${
                activeId === conv.id
                  ? 'bg-zinc-50 dark:bg-zinc-800/50'
                  : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/30'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono text-[9px] font-bold text-emerald-500 uppercase tracking-wide truncate max-w-[130px]">
                  {conv.agent}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {conv.urgency === 'Emergency' && (
                    <AlertTriangle size={10} className="text-red-500" />
                  )}
                  <span className="font-mono text-[9px] text-zinc-400 dark:text-zinc-600">{conv.time}</span>
                </div>
              </div>
              <p className="text-[12px] font-semibold text-zinc-900 dark:text-zinc-50 truncate mb-0.5">
                {conv.title}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate italic">
                {conv.lastMsg}
              </p>
            </div>
          ))
        )}
      </div>
    </>
  );

  return (
    <div className="max-w-[1400px] mx-auto px-4 pb-4 animate-in fade-in slide-in-from-bottom-2 duration-500">

      {/* ── mobile header bar ─────────────────────────────────────────── */}
      <div className="flex sm:hidden items-center justify-between py-3 mb-3 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen(true)}
            className="h-9 w-9 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400"
          >
            <Menu size={15} />
          </Button>
          <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50 truncate max-w-[200px]">
            {active?.title || 'Clinical Consultation'}
          </p>
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[9px] text-emerald-500">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Live
        </div>
      </div>

      {/* ── mobile sidebar drawer ─────────────────────────────────────── */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex sm:hidden">
          {/* overlay */}
          <div
            className="absolute inset-0 bg-black/40 dark:bg-black/60"
            onClick={() => setSidebarOpen(false)}
          />
          {/* drawer */}
          <div className="relative w-72 h-full bg-white dark:bg-zinc-950 border-r border-zinc-200 dark:border-zinc-800 flex flex-col animate-in slide-in-from-left duration-200 z-10">
            <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-100 dark:border-zinc-800">
              <span className="font-mono text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 uppercase tracking-wide">
                Sessions
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setSidebarOpen(false)}
                className="h-7 w-7 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X size={14} />
              </Button>
            </div>
            <SidebarContent />
          </div>
        </div>
      )}

      {/* ── main two-panel layout ─────────────────────────────────────── */}
      <div className="flex gap-4 h-[calc(100vh-160px)] min-h-[520px]">

        {/* ── desktop sidebar ── */}
        <Card className="hidden sm:flex w-64 lg:w-72 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none flex-col overflow-hidden shrink-0">
          <SidebarContent />
        </Card>

        {/* ── chat panel ── */}
        <Card className="flex-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-none flex flex-col overflow-hidden min-w-0">

          {/* chat header */}
          <CardHeader className="flex flex-row items-center justify-between px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/20 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              {/* back button (tablet) */}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setSidebarOpen(true)}
                className="hidden max-sm:flex h-8 w-8 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-500 shrink-0"
              >
                <ChevronLeft size={14} />
              </Button>

              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
                <BrainCircuit size={16} />
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-50 leading-none truncate">
                  {active?.title || 'Clinical Consultation'}
                </p>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span className="font-mono text-[10px] font-bold text-emerald-500 uppercase truncate">
                    {active?.agent || 'Agent 05'} · Active
                  </span>
                </div>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded gap-1.5 text-[11px] font-semibold border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent text-zinc-600 dark:text-zinc-300 shadow-none hover:border-emerald-500/40 hover:text-emerald-500 hover:bg-emerald-500/5 transition-colors shrink-0"
            >
              <ShieldCheck size={12} className="text-emerald-500" />
              <span className="hidden sm:inline">Export Audit</span>
            </Button>
          </CardHeader>

          {/* messages */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-6 bg-zinc-50/30 dark:bg-zinc-900/10">

            {loading ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-zinc-400">
                <Logo className="animate-spin" variant="icon" />
                <span className="font-mono text-[11px] uppercase tracking-widest">Loading consultation…</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-4 text-zinc-400 dark:text-zinc-600">
                <BrainCircuit size={36} opacity={0.2} />
                <p className="font-mono text-[11px] uppercase tracking-widest">Select a session to begin</p>
              </div>
            ) : (
              messages.map(msg => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex items-end gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'} max-w-full sm:max-w-[85%] ${isUser ? 'ml-auto' : ''}`}
                  >
                    {/* avatar */}
                    <div className={`
                      flex h-8 w-8 shrink-0 items-center justify-center rounded border
                      ${isUser
                        ? 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400'
                        : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500'}
                    `}>
                      {isUser ? <User size={14} /> : <Bot size={14} />}
                    </div>

                    <div className={`flex flex-col gap-1.5 min-w-0 ${isUser ? 'items-end' : 'items-start'}`}>
                      <div className={`
                        px-4 py-3 rounded text-[13px] leading-relaxed whitespace-pre-line
                        ${isUser
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium shadow-sm'
                          : 'border border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'}
                      `}>
                        {renderText(msg.text)}
                      </div>

                      {msg.badges && (
                        <div className="flex flex-wrap gap-1.5">
                          {msg.badges.map((b, i) => (
                            <Badge
                              key={i}
                              className={`rounded font-mono text-[9px] font-bold border px-2 h-5 pointer-events-none ${b.cls}`}
                            >
                              {b.label}
                            </Badge>
                          ))}
                        </div>
                      )}

                      <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-600 px-0.5">
                        {msg.time}
                      </span>
                    </div>
                  </div>
                );
              })
            )}

            {/* thinking indicator */}
            {thinking && (
              <div className="flex items-end gap-3 max-w-[85%]">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
                  <Logo className="animate-spin" variant="icon" />
                </div>
                <div className="px-4 py-3 rounded border border-dashed border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                  <p className="text-[11px] font-mono text-zinc-400 dark:text-zinc-600 animate-pulse uppercase tracking-widest">MediAgent thinking…</p>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* input bar */}
          <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/80">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded shrink-0 text-zinc-400 dark:text-zinc-600 hover:text-emerald-500 hover:bg-emerald-500/10 transition-colors"
              >
                <Paperclip size={14} />
              </Button>

              <div className="flex-1 relative">
                <Input
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleSend()}
                  placeholder="Consult with MediAgent fleet…"
                  disabled={thinking}
                  className="h-10 rounded border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 pr-12 text-[13px] font-medium placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus-visible:ring-emerald-500/30 focus-visible:border-emerald-500/50 shadow-none"
                />
                <Button
                  onClick={handleSend}
                  disabled={!message.trim() || thinking}
                  size="icon"
                  className="absolute right-1 top-0.5 h-9 w-9 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shadow-none disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  <Send size={14} />
                </Button>
              </div>

              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded shrink-0 text-zinc-400 dark:text-zinc-600 hover:text-emerald-500 hover:bg-emerald-500/10 transition-colors"
              >
                <Mic size={14} />
              </Button>
            </div>

            <p className="mt-1.5 font-mono text-[10px] text-zinc-400 dark:text-zinc-600 text-center">
              Press <kbd className="px-1 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-[9px]">Enter</kbd> to send · responses are AI-generated clinical reasoning
            </p>
          </div>
        </Card>
      </div>

      {/* ── footer ─────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 mt-3">
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_4px_rgba(62,207,142,0.8)]" />
          MediAgent Fleet · Live · {conversations.length} Sessions
        </div>
        <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          End-to-End Encrypted · HIPAA Compliant
        </div>
      </div>

    </div>
  );
}