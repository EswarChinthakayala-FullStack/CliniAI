import React, { useState, useRef, useEffect } from 'react';
import Logo from '../../components/Logo';
import { Card, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import {
  Send,
  Mic,
  BrainCircuit,
  Paperclip,
  User,
  Sparkles,
  ShieldCheck,
  MessageSquare,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

/* ─────────────────────────────────────────────────────────────────────────────
   tailwind.config.js: darkMode: 'class'
   Only `rounded` (4 px) used — no rounded-md / rounded-lg / rounded-xl anywhere.
   ───────────────────────────────────────────────────────────────────────────── */

import { io } from 'socket.io-client';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

export default function ChatAssistant() {
  const { token, user } = useAuth();
  const [messages, setMessages] = useState([
    {
      id: 1,
      role: 'assistant',
      text: `Hello! I'm your dedicated Health Assistant. I have access to your recent records. How can I help you today?`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const socketRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    // Initialize Socket
    socketRef.current = io('http://localhost:5000', {
      auth: { token }
    });

    socketRef.current.on('chat_response', (data) => {
      setMessages(prev => [...prev, {
        id: Date.now(),
        role: 'assistant',
        text: data.content || "Evaluation finished.",
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }]);
      setLoading(false);
    });

    // Web Speech API Initialization
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      
      recognitionRef.current.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        setInput(prev => prev + transcript);
        setIsRecording(false);
      };

      recognitionRef.current.onerror = () => setIsRecording(false);
      recognitionRef.current.onend = () => setIsRecording(false);
    }

    return () => {
      socketRef.current?.disconnect();
      recognitionRef.current?.stop();
    };
  }, [token]);

  // Load History
  useEffect(() => {
    const patientId = user?.patient_id || user?.id;
    if (patientId) {
      fetch(`http://localhost:5000/api/portal/chat/history/${patientId}`)
        .then(res => res.json())
        .then(data => {
          if (Array.isArray(data) && data.length > 0) {
            const mapped = data.map(m => ({
              id: m.id,
              role: m.role,
              text: m.content,
              time: new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            }));
            // Prepend greeting if it wasn't there? Actually, history should probably be everything.
            // If the user wants the greeting to STAY, we should probably keep it at the top.
            setMessages(prev => {
              const greeting = prev[0]?.id === 1 ? [prev[0]] : [];
              return [...greeting, ...mapped];
            });
          }
        })
        .catch(err => console.error("Failed to load chat history:", err));
    }
  }, [user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 128)}px`;
  }, [input]);

  const handleSend = () => {
    if (!input.trim() || loading) return;

    const userText = input.trim();
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    setMessages(prev => [...prev, { id: Date.now(), role: 'user', text: userText, time: now }]);
    
    // Emit through WebSocket
    socketRef.current.emit('chat_message', {
      patient_id: user?.patient_id || user?.id,
      message: userText
    });

    setInput('');
    setLoading(true);
  };

  const handleVoiceToggle = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
    } else {
      recognitionRef.current?.start();
      setIsRecording(true);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 pb-16 space-y-10 animate-in fade-in slide-in-from-bottom-3 duration-500">
     <div className="gw-grid-bg" />
      <div className="gw-glow" />
      {/* ── Page header ─────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between pb-7 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-3.5">
          {/* icon with online dot */}
          <div className="relative">
            <div className="flex h-10 w-10 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
              <BrainCircuit size={18} />
            </div>
            <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-950 animate-pulse" />
          </div>
          <div>
            <h1 className="text-[19px] font-bold tracking-tight leading-none mb-1 text-zinc-900 dark:text-zinc-50">
              Health Assistant
            </h1>
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
              AI-powered clinical consultation — always on
            </p>
          </div>
        </div>

        {/* status badges */}
        <div className="hidden sm:flex items-center gap-2">
          <Badge className="rounded font-mono text-[10px] font-bold uppercase tracking-wide border px-2.5 h-6 pointer-events-none bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 gap-1.5">
            <Sparkles size={10} className="text-emerald-500" />
            Multi-Modal
          </Badge>
          <Badge className="rounded font-mono text-[10px] font-bold uppercase tracking-wide border px-2.5 h-6 pointer-events-none bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/10 gap-1.5">
            <ShieldCheck size={10} />
            HIPAA Encrypted
          </Badge>
        </div>
      </div>

      {/* ── Chat window ─────────────────────────────────────────────────── */}
      <Card className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-none overflow-hidden flex flex-col h-[calc(100vh-280px)] min-h-[480px]">

        {/* messages */}
        <CardContent className="flex-1 overflow-y-auto p-6 space-y-5 min-h-0">

          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex items-end gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-300 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
              >
                {/* avatar */}
                <div className={`
                  flex h-7 w-7 shrink-0 items-center justify-center rounded border
                  ${isUser
                    ? 'border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                    : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500'}
                `}>
                  {isUser ? <User size={13} /> : <Sparkles size={13} />}
                </div>

                {/* bubble */}
                <div className={`flex flex-col gap-1 max-w-[75%] ${isUser ? 'items-end' : 'items-start'}`}>
                  <div className={`
                    px-4 py-3 rounded text-[13px] leading-relaxed font-medium
                    ${isUser
                      ? 'bg-emerald-500 text-zinc-950 shadow-[0_2px_12px_rgba(62,207,142,0.25)]'
                      : 'bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-100 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'}
                  `}>
                    {isUser ? (
                      msg.text
                    ) : (
                      <ReactMarkdown 
                        remarkPlugins={[remarkGfm]}
                        components={{
                          ul: ({ ...props }) => <ul className="list-disc ml-4 my-2 space-y-1" {...props} />,
                          ol: ({ ...props }) => <ol className="list-decimal ml-4 my-2 space-y-1" {...props} />,
                          li: ({ ...props }) => <li className="hover:text-emerald-500 transition-colors" {...props} />,
                          p: ({ ...props }) => <p className="mb-2 last:mb-0" {...props} />,
                          strong: ({ ...props }) => <strong className="font-bold text-emerald-600 dark:text-emerald-400" {...props} />,
                          a: ({ ...props }) => <a className="text-emerald-500 hover:underline decoration-emerald-500/30 underline-offset-4" {...props} />,
                          code: ({ inline, ...props }) => 
                            inline 
                              ? <code className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-1 rounded font-mono text-[11px]" {...props} />
                              : <pre className="bg-zinc-900 text-zinc-100 p-3 rounded font-mono text-[11px] my-3 overflow-x-auto border border-zinc-800"><code {...props} /></pre>
                        }}
                      >
                        {msg.text}
                      </ReactMarkdown>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-600 px-1">
                    {msg.time}
                  </span>
                </div>
              </div>
            );
          })}

          {/* typing indicator */}
          {loading && (
            <div className="flex items-end gap-2.5 animate-in fade-in duration-300">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
                <Loader2 className="animate-spin" variant="icon" />
              </div>
              <div className="px-4 py-3 rounded bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-100 dark:border-zinc-800">
                <p className="text-[11px] font-mono text-zinc-400 dark:text-zinc-600 animate-pulse uppercase tracking-widest">Assistant Thinking…</p>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </CardContent>

        {/* ── Input bar ── */}
        <div className="shrink-0 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 px-4 py-3">
          <div className="flex items-end gap-2">

            {/* text input wrapper */}
            <div className="
              flex-1 flex items-end gap-1 rounded
              border border-zinc-200 dark:border-zinc-700
              bg-white dark:bg-zinc-900
              focus-within:border-emerald-500/50
              focus-within:shadow-[0_0_0_3px_rgba(62,207,142,0.08)]
              transition-all px-3 py-2
            ">
              {/* attach */}
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 rounded shrink-0 text-zinc-400 dark:text-zinc-600 hover:text-emerald-500 hover:bg-emerald-500/10 transition-colors mb-0.5"
              >
                <Paperclip size={14} />
              </Button>

              {/* textarea */}
              <textarea
                ref={textareaRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKey}
                placeholder="Ask a health question…"
                rows={1}
                className="
                  flex-1 bg-transparent border-none outline-none resize-none
                  text-[13px] font-medium text-zinc-800 dark:text-zinc-200
                  placeholder:text-zinc-400 dark:placeholder:text-zinc-600
                  leading-relaxed py-1 px-1 min-h-[28px] max-h-32
                "
              />

              {/* mic */}
              <Button
                variant="ghost"
                size="icon"
                onClick={handleVoiceToggle}
                title={window.SpeechRecognition || window.webkitSpeechRecognition ? "Voice Input" : "Voice not supported in this browser"}
                className={`
                  h-7 w-7 rounded shrink-0 transition-colors mb-0.5
                  ${isRecording
                    ? 'text-red-500 bg-red-500/10 hover:bg-red-500/15'
                    : 'text-zinc-400 dark:text-zinc-600 hover:text-emerald-500 hover:bg-emerald-500/10'}
                `}
              >
                <Mic size={14} className={isRecording ? 'animate-pulse' : ''} />
              </Button>
            </div>

            {/* send button */}
            <Button
              onClick={handleSend}
              disabled={!input.trim() || loading}
              className="
                h-10 w-10 rounded shrink-0 p-0
                bg-emerald-500 hover:bg-emerald-400
                text-zinc-950 shadow-none
                disabled:opacity-40 disabled:pointer-events-none
                transition-colors
              "
            >
              <Send size={15} />
            </Button>
          </div>

          {/* hint */}
          <p className="mt-2 font-mono text-[10px] text-zinc-400 dark:text-zinc-600 px-1">
            Press <kbd className="px-1 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-[9px]">Enter</kbd> to send · <kbd className="px-1 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-[9px]">Shift+Enter</kbd> for new line
          </p>
        </div>
      </Card>

      {/* ── Footer strip ─────────────────────────────────────────────────── */}
      <div className="flex items-center justify-center gap-5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          End-to-End Encrypted
        </div>
        <div className="h-3 w-px bg-zinc-200 dark:border-zinc-800" />
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          <MessageSquare size={10} />
          AI-Human Hybrid Protocol
        </div>
        <div className="h-3 w-px bg-zinc-200 dark:border-zinc-800" />
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-300 dark:text-zinc-700">
          <ShieldCheck size={10} />
          HIPAA Secure
        </div>
      </div>

    </div>
  );
}