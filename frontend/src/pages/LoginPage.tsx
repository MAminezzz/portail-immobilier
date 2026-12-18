import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, KeyRound, Lock, Sparkles, UserCheck } from "lucide-react";
import { assetUrl } from "../api";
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
  const [searchParams] = useSearchParams();
  const shouldReduceMotion = useReducedMotion();

  const initialMode = searchParams.get("mode") === "register" ? "register" : "login";
  const redirectTarget = searchParams.get("redirect") || "/recherche";
  const reason = searchParams.get("reason");

  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMode(searchParams.get("mode") === "register" ? "register" : "login");
  }, [searchParams]);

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
      navigate(redirectTarget, { replace: true });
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
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de connexion");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      {reason && (
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 rounded-2xl bg-gradient-to-r from-navy-900 to-navy-800 border border-gold-400/40 text-white flex items-center gap-3 shadow-lg"
        >
          <div className="w-10 h-10 rounded-xl bg-gold-500/20 text-gold-300 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div className="text-sm">
            <div className="font-semibold text-gold-300">
              {reason === "detail"
                ? "Inscription requise pour consulter les détails complets du bien"
                : "Espace membre requis pour lancer une recherche personnalisée"}
            </div>
            <div className="text-xs text-slate-300 mt-0.5">
              Créez votre compte gratuitement en 10 secondes ou connectez-vous pour accéder aux fiches détaillées, à la
              carte interactive et à la prise de rendez-vous.
            </div>
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Auth Card */}
        <div className="lg:col-span-7 p-6 sm:p-8 rounded-3xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300/90 dark:border-gold-500/20 shadow-xl flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.2em] text-gold-600 dark:text-gold-400 font-semibold">
              <Sparkles className="w-3.5 h-3.5" /> Espace Privé AtlasImmo
            </div>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              {mode === "register" ? "Créer votre compte membre" : "Accéder à votre espace"}
            </h1>

            <div className="flex gap-2 my-6 p-1.5 rounded-2xl bg-slate-100 dark:bg-navy-900">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  mode === "login"
                    ? "bg-navy-900 text-gold-400 shadow"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                }`}
              >
                Connexion
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  mode === "register"
                    ? "bg-navy-900 text-gold-400 shadow"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                }`}
              >
                Créer un compte
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-sm">
              {mode === "register" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
                      Nom complet
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ex: Salma Benali"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-gold-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
                      Téléphone
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+212 6..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-gold-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
                  Adresse e-mail
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@exemple.ma"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-gold-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
                  Mot de passe
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-gold-500"
                />
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#F3D98B] via-[#E5C158] to-[#D4AF37] hover:from-[#FDE68A] hover:to-[#E5C158] text-navy-950 font-bold transition shadow-[0_6px_20px_rgba(212,175,55,0.35)] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy ? "Chargement..." : mode === "login" ? "Se connecter" : "Créer mon compte et continuer"}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>

        {/* Right Luxury Visual + 1-Click Demo Access */}
        <div className="lg:col-span-5 relative overflow-hidden rounded-3xl bg-navy-950 text-white border border-gold-500/30 shadow-xl p-6 flex flex-col justify-between">
          <img
            src={assetUrl("/images/hero-riad-marrakech.jpg")}
            alt="Riad de prestige au Maroc"
            className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/80 to-navy-900/60 pointer-events-none" />

          <div className="relative z-10 space-y-4">
            <div className="flex items-center gap-2 text-gold-300 font-bold">
              <KeyRound className="w-5 h-5" /> Accès rapide (Comptes démo)
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Testez immédiatement les espaces <strong>Client</strong>, <strong>Agent</strong> et{" "}
              <strong>Administrateur</strong> en un clic :
            </p>
            <div className="space-y-2.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => quickLogin(acc.email, acc.pwd)}
                  className="w-full p-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] backdrop-blur-md border border-white/10 hover:border-gold-400/50 text-left flex items-center justify-between transition cursor-pointer"
                >
                  <div>
                    <div className="font-semibold text-sm flex items-center gap-1.5 text-white">
                      <UserCheck className="w-4 h-4 text-gold-400" /> {acc.label}
                    </div>
                    <div className="text-xs font-mono text-slate-300 mt-0.5">
                      {acc.email} · {acc.pwd}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-gold-500/20 border border-gold-400/30 text-gold-300 text-[10px] uppercase font-bold">
                    {acc.role}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="relative z-10 pt-6 mt-6 border-t border-white/10 text-xs text-slate-300">
            Accès instantané aux 30 000 biens géolocalisés, recherches sur carte et organisation de visites privées.
          </div>
        </div>
      </div>
    </div>
  );
};
