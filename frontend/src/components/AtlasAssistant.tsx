import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  History,
  MapPin,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch, assetUrl, formatMad } from "../api";
import { useAuth } from "../context/AuthContext";

interface ChatAction {
  label: string;
  to: string;
}

interface ChatPropertyPreview {
  id: string;
  title: string;
  city: string;
  neighborhood: string;
  price_mad: number;
  surface_m2: number;
  transaction_type: string;
  image: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  actions?: ChatAction[];
  properties?: ChatPropertyPreview[];
  createdAt: string;
}

interface ChatSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

interface ChatApiResponse {
  reply: string;
  actions?: ChatAction[];
  properties?: ChatPropertyPreview[];
  intent?: string;
}

const STARTER_PROMPTS = [
  "Villa avec piscine à Anfa",
  "Prix moyen au m² à Rabat",
  "Où en sont mes visites ?",
  "Comment créer une alerte e-mail ?",
];

function formatRichText(text: string): React.ReactNode {
  return text.split("\n").map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return (
      <p key={i} className={i > 0 ? "mt-1.5" : ""}>
        {parts.map((part, j) => {
          if (part.startsWith("**") && part.endsWith("**")) {
            return (
              <strong key={j} className="font-bold text-navy-950 dark:text-gold-300">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (part.startsWith("*") && part.endsWith("*")) {
            return (
              <em key={j} className="italic opacity-90">
                {part.slice(1, -1)}
              </em>
            );
          }
          return <React.Fragment key={j}>{part}</React.Fragment>;
        })}
      </p>
    );
  });
}

function createFreshSession(userName?: string): ChatSession {
  const now = new Date().toISOString();
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: "Nouvelle discussion",
    updatedAt: now,
    messages: [
      {
        id: `m-welcome-${Date.now()}`,
        role: "assistant",
        text: `Bonjour${userName ? ` **${userName}**` : ""} ! Je suis **AtlasBot**, l'assistant virtuel connecté à AtlasImmo.\n\nJe peux trouver des biens en direct, vous donner le prix au m², suivre vos visites ou vos alertes et répondre à toutes vos questions.`,
        actions: [
          { label: "Explorer la carte", to: "/recherche" },
          { label: "Prix au m²", to: "/dashboard" },
        ],
        createdAt: now,
      },
    ],
  };
}

export const AtlasAssistant: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();

  const storageKey = useMemo(
    () => `atlasimmo_assistant_history_v1_${user?.id || "guest"}`,
    [user?.id]
  );

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"chat" | "history">("chat");
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatSession[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSessions(parsed);
          setActiveId(parsed[0].id);
          return;
        }
      }
    } catch {
      // ignore corrupted storage
    }
    const fresh = createFreshSession(user?.full_name);
    setSessions([fresh]);
    setActiveId(fresh.id);
  }, [storageKey, user?.full_name]);

  useEffect(() => {
    if (sessions.length > 0) {
      localStorage.setItem(storageKey, JSON.stringify(sessions.slice(0, 25)));
    }
  }, [sessions, storageKey]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeId) || sessions[0],
    [sessions, activeId]
  );

  useEffect(() => {
    if (open && tab === "chat") {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, tab, activeSession?.messages.length, sending]);

  const startNewChat = () => {
    const fresh = createFreshSession(user?.full_name);
    setSessions((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setTab("chat");
  };

  const deleteSession = (sid: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== sid);
      if (next.length === 0) {
        const fresh = createFreshSession(user?.full_name);
        setActiveId(fresh.id);
        return [fresh];
      }
      if (sid === activeId) setActiveId(next[0].id);
      return next;
    });
  };

  const sendMessage = async (textOverride?: string) => {
    const msgText = (textOverride ?? input).trim();
    if (!msgText || sending || !activeSession) return;
    if (!textOverride) setInput("");

    const now = new Date().toISOString();
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: msgText,
      createdAt: now,
    };

    const currentSessionId = activeSession.id;
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== currentSessionId) return s;
        const isFirstUser = !s.messages.some((m) => m.role === "user");
        return {
          ...s,
          title: isFirstUser ? (msgText.length > 44 ? `${msgText.slice(0, 44)}…` : msgText) : s.title,
          updatedAt: now,
          messages: [...s.messages, userMsg],
        };
      })
    );

    setSending(true);
    try {
      const res = await apiFetch<ChatApiResponse>("/api/assistant/chat", {
        method: "POST",
        body: JSON.stringify({ message: msgText }),
      });
      const botMsg: ChatMessage = {
        id: `b-${Date.now()}`,
        role: "assistant",
        text: res.reply,
        actions: res.actions || [],
        properties: res.properties || [],
        createdAt: new Date().toISOString(),
      };
      setSessions((prev) =>
        prev.map((s) =>
          s.id === currentSessionId
            ? { ...s, updatedAt: botMsg.createdAt, messages: [...s.messages, botMsg] }
            : s
        )
      );
    } catch {
      const fallbackMsg: ChatMessage = {
        id: `b-err-${Date.now()}`,
        role: "assistant",
        text: "Je suis là pour vous aider ! Essayez de préciser une ville, un type de bien ou utilisez les raccourcis ci-dessous pour explorer le portail.",
        actions: [
          { label: "Explorer les biens", to: "/recherche" },
          { label: "Prix au m²", to: "/dashboard" },
        ],
        createdAt: new Date().toISOString(),
      };
      setSessions((prev) =>
        prev.map((s) =>
          s.id === currentSessionId
            ? { ...s, updatedAt: fallbackMsg.createdAt, messages: [...s.messages, fallbackMsg] }
            : s
        )
      );
    } finally {
      setSending(false);
    }
  };

  const savedHistoryCount = sessions.filter((s) => s.messages.some((m) => m.role === "user")).length;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[9999] flex flex-col items-end">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="mb-3 w-[calc(100vw-2rem)] sm:w-[405px] h-[540px] max-h-[78vh] rounded-3xl overflow-hidden bg-ivory-50 dark:bg-navy-900 border border-gold-500/40 shadow-[0_24px_64px_-12px_rgba(7,13,31,0.65)] flex flex-col"
            role="dialog"
            aria-label="Assistant virtuel AtlasBot"
          >
            {/* Assistant Header with History & New Chat Icons */}
            <div className="px-4 py-3.5 bg-gradient-to-r from-[#060C1E] via-[#0F1F44] to-[#060C1E] text-white border-b border-gold-400/35 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FDE68A] via-[#D4AF37] to-[#9A6F10] text-navy-950 flex items-center justify-center shadow shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm leading-tight flex items-center gap-1.5">
                    <span>AtlasBot</span>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[9px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> En ligne
                    </span>
                  </div>
                  <div className="text-[11px] text-gold-300/90 truncate">
                    Assistance connectée · 30 000 biens
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setTab((t) => (t === "history" ? "chat" : "history"))}
                  title="Historique des conversations"
                  aria-label="Historique des conversations"
                  className={`relative inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
                    tab === "history"
                      ? "bg-gold-400 text-navy-950"
                      : "bg-white/10 hover:bg-white/20 text-slate-200"
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Historique</span>
                  {savedHistoryCount > 0 && (
                    <span className="px-1.5 rounded-full bg-navy-950/75 text-gold-300 text-[10px]">
                      {savedHistoryCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={startNewChat}
                  title="Nouvelle discussion"
                  aria-label="Nouvelle discussion"
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-gold-300 transition cursor-pointer"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  title="Fermer"
                  aria-label="Fermer l'assistant"
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-rose-500/25 text-slate-300 hover:text-rose-200 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {tab === "history" ? (
              <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
                  <span className="font-semibold uppercase tracking-wider text-[10px]">
                    Historique des conversations ({sessions.length})
                  </span>
                  <button
                    type="button"
                    onClick={startNewChat}
                    className="font-semibold text-gold-600 dark:text-gold-400 hover:underline cursor-pointer"
                  >
                    + Nouvelle
                  </button>
                </div>

                {sessions.map((s) => {
                  const isCurrent = s.id === activeSession?.id;
                  const lastMsg = s.messages[s.messages.length - 1];
                  return (
                    <div
                      key={s.id}
                      onClick={() => {
                        setActiveId(s.id);
                        setTab("chat");
                      }}
                      className={`p-3 rounded-2xl border transition cursor-pointer flex items-start justify-between gap-2 ${
                        isCurrent
                          ? "bg-gold-500/15 border-gold-500/60"
                          : "bg-white dark:bg-navy-800 border-ivory-300 dark:border-slate-700 hover:border-gold-500/40"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-navy-900 dark:text-white truncate">
                          {s.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {lastMsg?.text.replace(/\*\*/g, "")}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          {s.messages.length} msg · {new Date(s.updatedAt).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => deleteSession(s.id, e)}
                        aria-label="Supprimer cette discussion"
                        className="p-1 text-slate-400 hover:text-rose-500 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <>
                {/* Conversation Messages */}
                <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                  {activeSession?.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                          m.role === "user"
                            ? "bg-gradient-to-r from-navy-900 to-navy-800 text-white border border-gold-500/30 rounded-br-sm"
                            : "bg-white dark:bg-navy-800 text-slate-700 dark:text-slate-200 border border-ivory-300 dark:border-slate-700 rounded-bl-sm"
                        }`}
                      >
                        {formatRichText(m.text)}
                      </div>

                      {/* Property suggestions inside chat */}
                      {m.properties && m.properties.length > 0 && (
                        <div className="mt-2 w-full space-y-1.5">
                          {m.properties.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => navigate(`/biens/${p.id}`)}
                              className="w-full text-left p-2 rounded-xl bg-white dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/25 hover:border-gold-500 transition flex items-center gap-2.5 cursor-pointer shadow-sm"
                            >
                              <img
                                src={assetUrl(p.image)}
                                alt={p.title}
                                className="w-12 h-12 rounded-lg object-cover shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="font-semibold text-[11px] text-navy-900 dark:text-white truncate">
                                  {p.title}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                                  <MapPin className="w-3 h-3 text-gold-500 shrink-0" />
                                  {p.neighborhood}, {p.city} · {p.surface_m2} m²
                                </div>
                                <div className="text-[11px] font-bold text-gold-600 dark:text-gold-400">
                                  {formatMad(p.price_mad, p.transaction_type)}
                                </div>
                              </div>
                              <ArrowRight className="w-3.5 h-3.5 text-gold-500 shrink-0" />
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Action shortcut pills */}
                      {m.actions && m.actions.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {m.actions.map((act) => (
                            <button
                              key={`${act.to}-${act.label}`}
                              type="button"
                              onClick={() => navigate(act.to)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gold-500/15 hover:bg-gold-500/30 border border-gold-500/40 text-navy-900 dark:text-gold-300 text-[11px] font-semibold transition cursor-pointer"
                            >
                              {act.label} <ArrowRight className="w-3 h-3" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}

                  {sending && (
                    <div className="flex items-start">
                      <div className="px-3.5 py-2.5 rounded-2xl bg-white dark:bg-navy-800 border border-ivory-300 dark:border-slate-700 text-xs text-slate-500 flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-gold-500 animate-spin" />
                        <span>AtlasBot analyse votre demande...</span>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Quick Suggestion Chips */}
                <div className="px-3 py-1.5 border-t border-ivory-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {STARTER_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendMessage(q)}
                      disabled={sending}
                      className="shrink-0 px-2.5 py-1 rounded-full bg-white dark:bg-navy-800 border border-ivory-300 dark:border-slate-700 hover:border-gold-500 text-[10px] font-medium text-navy-900 dark:text-slate-200 transition cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                {/* Message Composer */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendMessage();
                  }}
                  className="p-3 bg-white dark:bg-navy-800 border-t border-ivory-300 dark:border-gold-500/20 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Posez votre question (bien, prix, visite...)"
                    aria-label="Message pour AtlasBot"
                    className="flex-1 px-3.5 py-2 rounded-xl bg-ivory-50 dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-gold-500"
                  />
                  <button
                    type="submit"
                    disabled={sending || !input.trim()}
                    aria-label="Envoyer"
                    className="p-2.5 rounded-xl bg-gradient-to-r from-gold-300 to-gold-500 text-navy-950 font-bold shadow hover:opacity-95 disabled:opacity-40 transition cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Luxury Floating Chatbot Launcher Icon (with History Badge) */}
      <motion.button
        type="button"
        whileHover={shouldReduceMotion ? undefined : { scale: 1.06, y: -2 }}
        whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
        onClick={() => setOpen((o) => !o)}
        aria-label="Ouvrir l'assistant virtuel AtlasBot et son historique"
        className="group relative flex items-center gap-2.5 pl-3.5 pr-4 py-3 rounded-2xl bg-gradient-to-r from-[#070E24] via-[#11244D] to-[#070E24] text-white border border-gold-400/60 shadow-[0_14px_38px_rgba(7,13,31,0.55)] cursor-pointer"
      >
        <span className="absolute -inset-0.5 rounded-2xl bg-gradient-to-r from-gold-300/35 to-amber-500/20 blur opacity-60 group-hover:opacity-100 transition duration-500 -z-10" />
        <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-[#FDE68A] via-[#D4AF37] to-[#9A6F10] text-navy-950 flex items-center justify-center shadow">
          {open ? <X className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
          {!open && (
            <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-400 border-2 border-navy-950 animate-pulse" />
          )}
        </div>
        <div className="text-left hidden sm:block">
          <div className="text-xs font-extrabold tracking-tight text-white flex items-center gap-1.5">
            <span>Assistant AtlasBot</span>
            <Sparkles className="w-3 h-3 text-gold-300" />
          </div>
          <div className="text-[10px] text-gold-300/90 flex items-center gap-1">
            <History className="w-2.5 h-2.5" />
            <span>
              {savedHistoryCount > 0 ? `${savedHistoryCount} conv. · ` : ""}Questions & Historique
            </span>
          </div>
        </div>
      </motion.button>
    </div>
  );
};
