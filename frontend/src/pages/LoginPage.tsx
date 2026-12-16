import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { KeyRound, UserCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const DEMO_ACCOUNTS = [
  { label: "Client (Salma)", email: "client@atlasimmo.ma", pwd: "AtlasClient2026!", role: "client" },
  { label: "Agent Casablanca (Amine)", email: "agent.casa@atlasimmo.ma", pwd: "AtlasAgent2026!", role: "agent" },
  { label: "Agent Rabat (Mouad)", email: "agent.rabat@atlasimmo.ma", pwd: "AtlasAgent2026!", role: "agent" },
  { label: "Admin (Karim)", email: "admin@atlasimmo.ma", pwd: "AtlasAdmin2026!", role: "admin" },
];

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(email, password, fullName, phone);
      }
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de connexion");
    } finally {
      setBusy(false);
    }
  };

  const quickLogin = async (demoEmail: string, demoPwd: string) => {
    setError(null);
    setBusy(true);
    try {
      await login(demoEmail, demoPwd);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de connexion");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
      <div className="p-6 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 shadow-lg">
        <div className="flex gap-2 mb-6 p-1 rounded-xl bg-slate-100 dark:bg-navy-900">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`flex-1 py-2 rounded-lg text-sm font-semibold transition ${
              mode === "login" ? "bg-navy-900 text-gold-400" : ""
            }`}
          >
            Connexion
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`flex-1 py-2 rounded-lg text-sm font-semibold transition ${
              mode === "register" ? "bg-navy-900 text-gold-400" : ""
            }`}
          >
            Créer un compte
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          {mode === "register" && (
            <>
              <div>
                <label className="block text-xs font-medium mb-1">Nom complet</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Téléphone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+212 6..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium mb-1">E-mail</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Mot de passe</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-300 text-xs">{error}</div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 font-bold transition shadow"
          >
            {busy ? "Chargement..." : mode === "login" ? "Se connecter" : "S'inscrire"}
          </button>
        </form>
      </div>

      <div className="p-6 rounded-2xl bg-navy-900 text-white border border-gold-500/30 shadow-lg space-y-4">
        <div className="flex items-center gap-2 text-gold-400 font-bold">
          <KeyRound className="w-5 h-5" /> Comptes de démonstration (1 clic)
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          Testez immédiatement les rôles <strong>Client</strong>, <strong>Agent</strong> et <strong>Admin</strong> :
        </p>
        <div className="space-y-2.5">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              onClick={() => quickLogin(acc.email, acc.pwd)}
              className="w-full p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-left flex items-center justify-between transition"
            >
              <div>
                <div className="font-semibold text-sm flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-gold-400" /> {acc.label}
                </div>
                <div className="text-xs font-mono text-slate-400 mt-0.5">{acc.email} · {acc.pwd}</div>
              </div>
              <span className="px-2 py-0.5 rounded bg-gold-500/20 text-gold-300 text-[10px] uppercase font-bold">
                {acc.role}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
