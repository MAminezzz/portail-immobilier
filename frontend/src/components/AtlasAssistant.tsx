import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  History,
  Lock,
  LogIn,
  MapPin,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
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
  address?: string;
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
  conversation_id: string;
  title: string;
  updatedAt: string;
  reply: string;
  actions?: ChatAction[];
  properties?: ChatPropertyPreview[];
  intent?: string;
}

const STARTER_PROMPTS = [
  "Résume mes données",
  "Mes visites & alertes",
  "Compare Casablanca et Rabat",
  "Villa piscine Marrakech",
  "Simule un crédit 2M MAD",
];

function renderInlineMarkdown(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, j) => {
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
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={j} className="px-1 py-0.5 rounded bg-navy-900/10 dark:bg-white/10 font-mono text-[10px]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={j}>{part}</React.Fragment>;
  });
}

function formatRichText(text: string): React.ReactNode {
  const lines = text.split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Markdown table block
    if (line.trim().startsWith("|") && i + 1 < lines.length && lines[i + 1].includes("---")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const parseRow = (row: string) =>
        row
          .split("|")
          .slice(1, -1)
          .map((c) => c.trim());
      const headers = parseRow(tableLines[0]);
      const rows = tableLines.slice(2).map(parseRow);
      blocks.push(
        <div key={`tbl-${i}`} className="my-2 overflow-x-auto rounded-xl border border-ivory-300 dark:border-slate-600">
          <table className="w-full text-left text-[10.5px] border-collapse">
            <thead className="bg-navy-900 text-gold-300">
              <tr>
                {headers.map((h, hi) => (
                  <th key={hi} className="px-2 py-1.5 font-semibold whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-200 dark:divide-slate-700 bg-white/80 dark:bg-navy-900/60">
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((cell, ci) => (
                    <td key={ci} className="px-2 py-1.5">
                      {renderInlineMarkdown(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (line.startsWith("### ")) {
      blocks.push(
        <h4 key={`h-${i}`} className="font-display font-bold text-[13px] text-navy-900 dark:text-gold-300 mt-1.5 mb-1">
          {renderInlineMarkdown(line.slice(4))}
        </h4>
      );
      i++;
      continue;
    }

    if (line.trim().startsWith("- ")) {
      blocks.push(
        <div key={`li-${i}`} className="flex items-start gap-1.5 mt-1 pl-0.5">
          <span className="text-gold-500 font-bold leading-relaxed">•</span>
          <span className="flex-1">{renderInlineMarkdown(line.trim().slice(2))}</span>
        </div>
      );
      i++;
      continue;
    }

    if (line.trim() === "") {
      blocks.push(<div key={`sp-${i}`} className="h-1.5" />);
      i++;
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="mt-1 first:mt-0">
        {renderInlineMarkdown(line)}
      </p>
    );
    i++;
  }

  return blocks;
}

function createDraftSession(userName: string, email: string): ChatSession {
  const now = new Date().toISOString();
  return {
    id: `draft-${Date.now()}`,
    title: "Nouvelle discussion",
    updatedAt: now,
    messages: [
      {
        id: `m-welcome-${Date.now()}`,
        role: "assistant",
        text: `Bonjour **${userName}** ! Je suis **AtlasBot**, votre conseiller virtuel privé.\n\nCet espace est rattaché uniquement à **${email}** : vos échanges et votre historique restent confidentiels.`,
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
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"chat" | "history">("chat");
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Strict per-user isolation: wipe memory on logout/user switch and load only current user's private sessions
  useEffect(() => {
    let cancelled = false;
    setSessions([]);
    setActiveId("");
    setTab("chat");

    if (!user) {
      return;
    }

    const loadPrivateConversations = async () => {
      setLoadingHistory(true);
      try {
        const data = await apiFetch<{ user_id: string; items: ChatSession[] }>("/api/assistant/conversations");
        if (cancelled) return;
        if (Array.isArray(data.items) && data.items.length > 0) {
          setSessions(data.items);
          setActiveId(data.items[0].id);
        } else {
          const draft = createDraftSession(user.full_name, user.email);
          setSessions([draft]);
          setActiveId(draft.id);
        }
      } catch {
        if (cancelled) return;
        const draft = createDraftSession(user.full_name, user.email);
        setSessions([draft]);
        setActiveId(draft.id);
      } finally {
        if (!cancelled) setLoadingHistory(false);
      }
    };

    loadPrivateConversations();
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.email, user?.full_name]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeId) || sessions[0],
    [sessions, activeId]
  );

  useEffect(() => {
    if (open && tab === "chat" && user) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, tab, user, activeSession?.messages.length, sending]);

  const startNewChat = async () => {
    if (!user) return;
    try {
      const created = await apiFetch<ChatSession>("/api/assistant/conversations", { method: "POST" });
      setSessions((prev) => [created, ...prev.filter((s) => !s.id.startsWith("draft-") || s.messages.some((m) => m.role === "user"))]);
      setActiveId(created.id);
      setTab("chat");
    } catch {
      const draft = createDraftSession(user.full_name, user.email);
      setSessions((prev) => [draft, ...prev]);
      setActiveId(draft.id);
      setTab("chat");
    }
  };

  const deleteSession = async (sid: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) return;
    if (!sid.startsWith("draft-")) {
      try {
        await apiFetch(`/api/assistant/conversations/${sid}`, { method: "DELETE" });
      } catch {
        // continue local state update cleanly
      }
    }
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== sid);
      if (next.length === 0) {
        const draft = createDraftSession(user.full_name, user.email);
        setActiveId(draft.id);
        return [draft];
      }
      if (sid === activeId) setActiveId(next[0].id);
      return next;
    });
  };

  const sendMessage = async (textOverride?: string) => {
    if (!user) return;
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
    const persistedId = currentSessionId.startsWith("draft-") ? null : currentSessionId;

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
        body: JSON.stringify({
          message: msgText,
          conversation_id: persistedId,
        }),
      });
      const botMsg: ChatMessage = {
        id: `b-${Date.now()}`,
        role: "assistant",
        text: res.reply,
        actions: res.actions || [],
        properties: res.properties || [],
        createdAt: res.updatedAt || new Date().toISOString(),
      };
      setSessions((prev) =>
        prev.map((s) =>
          s.id === currentSessionId
            ? {
                ...s,
                id: res.conversation_id || s.id,
                title: res.title || s.title,
                updatedAt: res.updatedAt || botMsg.createdAt,
                messages: [...s.messages, botMsg],
              }
            : s
        )
      );
      if (res.conversation_id && currentSessionId !== res.conversation_id) {
        setActiveId(res.conversation_id);
      }
    } catch {
      const fallbackMsg: ChatMessage = {
        id: `b-err-${Date.now()}`,
        role: "assistant",
        text: "Votre session semble avoir expiré ou une erreur réseau est survenue. Reconnectez-vous ou réessayez.",
        actions: [{ label: "Explorer les biens", to: "/recherche" }],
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

  const savedHistoryCount = user
    ? sessions.filter((s) => s.messages.some((m) => m.role === "user")).length
    : 0;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[9999] flex flex-col items-end">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="mb-3 w-[calc(100vw-2rem)] sm:w-[410px] h-[550px] max-h-[78vh] rounded-3xl overflow-hidden bg-ivory-50 dark:bg-navy-900 border border-gold-500/40 shadow-[0_24px_64px_-12px_rgba(7,13,31,0.65)] flex flex-col"
            role="dialog"
            aria-label="Assistant virtuel privé AtlasBot"
          >
            {/* Assistant Header */}
            <div className="px-4 py-3.5 bg-gradient-to-r from-[#060C1E] via-[#0F1F44] to-[#060C1E] text-white border-b border-gold-400/35 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FDE68A] via-[#D4AF37] to-[#9A6F10] text-navy-950 flex items-center justify-center shadow shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm leading-tight flex items-center gap-1.5">
                    <span>AtlasBot</span>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[9px] font-bold">
                      <Lock className="w-2.5 h-2.5" /> Privé
                    </span>
                  </div>
                  <div className="text-[11px] text-gold-300/90 truncate">
                    {user ? `${user.full_name} · Espace personnel` : "Connexion personnelle requise"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {user && (
                  <>
                    <button
                      type="button"
                      onClick={() => setTab((t) => (t === "history" ? "chat" : "history"))}
                      title="Historique privé des conversations"
                      aria-label="Historique privé des conversations"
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
                      title="Nouvelle discussion privée"
                      aria-label="Nouvelle discussion privée"
                      className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-gold-300 transition cursor-pointer"
                    >
                      <MessageSquarePlus className="w-4 h-4" />
                    </button>
                  </>
                )}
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

            {/* Gate when unauthenticated: strict private per-user access */}
            {!user && !authLoading ? (
              <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-navy-900 to-navy-800 border border-gold-500/50 text-gold-400 flex items-center justify-center shadow-lg">
                  <ShieldCheck className="w-7 h-7" />
                </div>
                <div className="space-y-2 max-w-xs">
                  <h3 className="font-display text-lg font-bold text-navy-900 dark:text-white">
                    Accès privé AtlasBot
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Pour garantir la confidentialité de vos échanges, chaque utilisateur dispose de son propre assistant virtuel et d'un historique privé inaccessible aux autres comptes.
                  </p>
                </div>
                <div className="w-full max-w-xs space-y-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      navigate("/connexion");
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-gold-300 to-gold-500 text-navy-950 text-xs font-bold shadow flex items-center justify-center gap-2 hover:opacity-95 transition cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    Se connecter à mon espace
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      navigate("/connexion");
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-navy-800 border border-ivory-300 dark:border-slate-700 text-navy-900 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 hover:border-gold-500 transition cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4 text-gold-500" />
                    Créer un compte privé
                  </button>
                </div>
              </div>
            ) : tab === "history" ? (
              <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
                  <span className="font-semibold uppercase tracking-wider text-[10px] flex items-center gap-1">
                    <Lock className="w-3 h-3 text-gold-500" />
                    Historique privé ({sessions.length})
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
                          {s.messages.length} msg ·{" "}
                          {new Date(s.updatedAt).toLocaleString("fr-FR", {
                            day: "2-digit",
                            month: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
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
                {/* Private identity banner */}
                <div className="px-3.5 py-1.5 bg-navy-950/5 dark:bg-navy-950/40 border-b border-ivory-200 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                  <span className="flex items-center gap-1 truncate">
                    <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
                    Conversation privée · <strong className="text-navy-900 dark:text-slate-200 truncate">{user?.email}</strong>
                  </span>
                  <span className="uppercase font-bold text-gold-600 dark:text-gold-400 shrink-0 ml-2">
                    {user?.role}
                  </span>
                </div>

                {/* Conversation Messages */}
                <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                  {loadingHistory ? (
                    <div className="text-xs text-slate-500 py-8 text-center">
                      Chargement de vos discussions privées...
                    </div>
                  ) : (
                    activeSession?.messages.map((m) => (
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
                                    {p.address ? `${p.address} · ` : ""}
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
                    ))
                  )}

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

      {/* Luxury Floating Chatbot Launcher Icon */}
      <motion.button
        type="button"
        whileHover={shouldReduceMotion ? undefined : { scale: 1.06, y: -2 }}
        whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
        onClick={() => setOpen((o) => !o)}
        aria-label="Ouvrir l'assistant virtuel privé AtlasBot"
        className="group relative flex items-center gap-2.5 pl-3.5 pr-4 py-3 rounded-2xl bg-gradient-to-r from-[#070E24] via-[#11244D] to-[#070E24] text-white border border-gold-400/60 shadow-[0_14px_38px_rgba(7,13,31,0.55)] cursor-pointer"
      >
        <span className="absolute -inset-0.5 rounded-2xl bg-gradient-to-r from-gold-300/35 to-amber-500/20 blur opacity-60 group-hover:opacity-100 transition duration-500 -z-10" />
        <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-[#FDE68A] via-[#D4AF37] to-[#9A6F10] text-navy-950 flex items-center justify-center shadow">
          {open ? <X className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
          {!open && (
            <span
              className={`absolute -top-1 -right-1 w-3 h-3 rounded-full border-2 border-navy-950 ${
                user ? "bg-emerald-400 animate-pulse" : "bg-gold-400"
              }`}
            />
          )}
        </div>
        <div className="text-left hidden sm:block">
          <div className="text-xs font-extrabold tracking-tight text-white flex items-center gap-1.5">
            <span>Assistant AtlasBot</span>
            {user ? <Sparkles className="w-3 h-3 text-gold-300" /> : <Lock className="w-3 h-3 text-gold-300" />}
          </div>
          <div className="text-[10px] text-gold-300/90 flex items-center gap-1">
            {user ? (
              <>
                <History className="w-2.5 h-2.5" />
                <span>
                  {savedHistoryCount > 0 ? `${savedHistoryCount} conv. privée(s)` : "Espace & historique privés"}
                </span>
              </>
            ) : (
              <>
                <Lock className="w-2.5 h-2.5" />
                <span>Accès privé · Connexion requise</span>
              </>
            )}
          </div>
        </div>
      </motion.button>
    </div>
  );
};
