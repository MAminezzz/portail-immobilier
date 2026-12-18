import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BellRing,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  Eye,
  EyeOff,
  Heart,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { assetUrl } from "../api";
import { useAuth } from "../context/AuthContext";

const SHOWCASE_VISUALS = [
  {
    image: "/images/hero-villa-anfa.jpg",
    city: "Casablanca · Anfa",
    caption: "Villas d'architecte & résidences privées",
  },
  {
    image: "/images/hero-riad-marrakech.jpg",
    city: "Marrakech · Médina & Hivernage",
    caption: "Riads authentiques & domaines arborés",
  },
  {
    image: "/images/hero-salon-rabat.jpg",
    city: "Rabat · Souissi & Hay Riad",
    caption: "Appartements design & quartiers diplomatiques",
  },
];

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const shouldReduceMotion = useReducedMotion();

  const initialMode = searchParams.get("mode") === "register" ? "register" : "login";
  const reason = searchParams.get("reason");
  const rawRedirect = searchParams.get("redirect") || "";
  // Always land on Recherche after login/register (unless user clicked a specific property card while logged out)
  const postAuthTarget =
    reason === "detail" && rawRedirect.startsWith("/biens/") ? rawRedirect : "/recherche";

  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [visualIdx, setVisualIdx] = useState(0);

  useEffect(() => {
    setMode(searchParams.get("mode") === "register" ? "register" : "login");
  }, [searchParams]);

  useEffect(() => {
    if (shouldReduceMotion) return;
    const t = setInterval(() => setVisualIdx((i) => (i + 1) % SHOWCASE_VISUALS.length), 4500);
    return () => clearInterval(t);
  }, [shouldReduceMotion]);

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
      navigate(postAuthTarget, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Identifiants invalides");
    } finally {
      setBusy(false);
    }
  };

  const activeVisual = SHOWCASE_VISUALS[visualIdx];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      {reason && (
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 rounded-2xl bg-gradient-to-r from-navy-900 via-navy-800 to-navy-900 border border-gold-400/40 text-white flex items-center gap-3 shadow-lg"
        >
          <div className="w-10 h-10 rounded-xl bg-gold-500/20 text-gold-300 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div className="text-sm">
            <div className="font-semibold text-gold-300">
              {reason === "detail"
                ? "Espace membre requis pour consulter la fiche complète du bien"
                : "Connectez-vous pour accéder à la recherche cartographique complète"}
            </div>
            <div className="text-xs text-slate-300 mt-0.5">
              Créez votre compte gratuitement en quelques secondes pour explorer les 30 000 annonces, dessiner votre zone sur la carte et recevoir des alertes e-mail.
            </div>
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Auth Form */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="lg:col-span-6 p-7 sm:p-9 rounded-3xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300/90 dark:border-gold-500/25 shadow-[0_24px_60px_-20px_rgba(13,27,54,0.22)] flex flex-col justify-between"
        >
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.22em] text-gold-600 dark:text-gold-400">
              <Sparkles className="w-3.5 h-3.5" /> Espace Privé AtlasImmo
            </div>
            <h1 className="mt-2 font-display text-3xl sm:text-[2.1rem] font-bold text-navy-900 dark:text-white leading-tight">
              {mode === "login" ? "Bon retour sur AtlasImmo" : "Créer votre compte"}
            </h1>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              {mode === "login"
                ? "Accédez directement à la recherche sur carte, vos favoris et vos alertes."
                : "Rejoignez notre portail pour sauvegarder vos recherches et recevoir des alertes par e-mail."}
            </p>

            <div className="mt-6 grid grid-cols-2 p-1.5 rounded-2xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 shadow-inner">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  mode === "login"
                    ? "bg-navy-900 text-gold-300 shadow"
                    : "text-slate-600 dark:text-slate-300 hover:text-navy-900 dark:hover:text-white"
                }`}
              >
                Connexion
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                className={`py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  mode === "register"
                    ? "bg-navy-900 text-gold-300 shadow"
                    : "text-slate-600 dark:text-slate-300 hover:text-navy-900 dark:hover:text-white"
                }`}
              >
                Créer un compte
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {mode === "register" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="auth-fullname" className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-200">
                      Nom complet
                    </label>
                    <div className="relative">
                      <UserCheck className="w-4 h-4 text-gold-500 absolute left-3.5 top-3.5" />
                      <input
                        id="auth-fullname"
                        type="text"
                        required
                        minLength={2}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Votre nom complet"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="auth-phone" className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-200">
                      Téléphone
                    </label>
                    <input
                      id="auth-phone"
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+212 6 XX XX XX XX"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-200">
                  Adresse e-mail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-gold-500 absolute left-3.5 top-3.5" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nom@domaine.ma"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
                  />
                </div>
                {mode === "register" && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Vos alertes immobilières et confirmations de visite seront envoyées à cette adresse.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-200">
                  Mot de passe
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gold-500 absolute left-3.5 top-3.5" />
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 caractères"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                    className="absolute right-3 top-2.5 p-1 text-slate-400 hover:text-gold-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-medium"
                >
                  {error}
                </div>
              )}

              <motion.button
                type="submit"
                disabled={busy}
                whileHover={shouldReduceMotion ? undefined : { scale: 1.01 }}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.99 }}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#F3D98B] via-[#E5C158] to-[#D4AF37] hover:from-[#FDE68A] hover:to-[#E5C158] text-navy-950 font-bold transition shadow-[0_10px_28px_rgba(212,175,55,0.38)] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy
                  ? "Authentification en cours..."
                  : mode === "login"
                    ? "Accéder à la recherche"
                    : "Créer mon compte et explorer"}
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </form>
          </div>

          <div className="mt-6 pt-4 border-t border-ivory-300 dark:border-slate-700/70 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> Connexion chiffrée &amp; session sécurisée
            </span>
            <span>8 villes · 31 quartiers</span>
          </div>
        </motion.div>

        {/* Right Editorial Luxury Showcase (NO credentials exposed) */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08 }}
          className="lg:col-span-6 relative overflow-hidden rounded-3xl bg-navy-950 text-white border border-gold-500/35 shadow-2xl p-7 sm:p-9 flex flex-col justify-between min-h-[500px]"
        >
          <AnimatePresence mode="sync">
            <motion.img
              key={activeVisual.image}
              src={assetUrl(activeVisual.image)}
              alt={activeVisual.caption}
              initial={shouldReduceMotion ? { opacity: 0.38 } : { opacity: 0, scale: 1.05 }}
              animate={{ opacity: 0.36, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.9 }}
              className="absolute inset-0 w-full h-full object-cover pointer-events-none"
            />
          </AnimatePresence>
          <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/80 to-navy-900/55 pointer-events-none" />

          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-gold-400/40 text-gold-300 text-xs font-semibold">
              <MapPin className="w-3.5 h-3.5" /> {activeVisual.city}
            </span>
            <div className="flex gap-1.5">
              {SHOWCASE_VISUALS.map((v, idx) => (
                <button
                  key={v.city}
                  type="button"
                  onClick={() => setVisualIdx(idx)}
                  aria-label={`Afficher ${v.city}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === visualIdx ? "w-6 bg-gold-400" : "w-2 bg-white/35 hover:bg-white/70"
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="relative z-10 my-6 space-y-5">
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-gold-300 font-semibold">
                Privilèges Membres AtlasImmo
              </div>
              <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white leading-snug">
                Tout l&apos;immobilier au Maroc, géolocalisé à la perfection.
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  icon: Building2,
                  title: "30 000+ biens vérifiés",
                  desc: "Villas, riads, appartements et duplex avec prix transparents au m².",
                },
                {
                  icon: BellRing,
                  title: "Alertes e-mail en direct",
                  desc: "Soyez averti instantanément dès qu'une annonce correspond à vos critères.",
                },
                {
                  icon: CalendarCheck2,
                  title: "Visites privées confirmées",
                  desc: "Réservez votre créneau en ligne avec suivi en temps réel de votre conseiller.",
                },
                {
                  icon: Heart,
                  title: "Favoris & carte sur-mesure",
                  desc: "Dessinez votre quartier sur la carte et conservez vos coups de cœur.",
                },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="p-3.5 rounded-2xl bg-white/[0.07] backdrop-blur-md border border-white/10 space-y-1"
                  >
                    <div className="flex items-center gap-2 text-gold-300 font-bold text-xs">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{feat.title}</span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{feat.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between pt-4 border-t border-white/15 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
              <CheckCircle2 className="w-4 h-4" /> Inscription client gratuite &amp; immédiate
            </span>
            <span className="text-gold-300/90 font-medium">{activeVisual.caption}</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
