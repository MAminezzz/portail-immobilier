import React, { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import {
  ArrowRight,
  BellRing,
  Building2,
  CalendarCheck2,
  Compass,
  LogIn,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
  UserPlus,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../api";

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();

  const [dark, setDark] = useState(() => localStorage.getItem("atlas_theme") === "dark");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const [visitBadgeCount, setVisitBadgeCount] = useState(0);

  useEffect(() => {
    if (!user) {
      setUnreadAlerts(0);
      setVisitBadgeCount(0);
      return;
    }
    const fetchCounts = () => {
      apiFetch<{ unread_count: number }>("/api/alerts")
        .then((res) => setUnreadAlerts(res.unread_count || 0))
        .catch(() => {});
      apiFetch<{ summary?: { confirmed_count: number; pending_count: number } }>("/api/visits")
        .then((res) => {
          const sum = res.summary;
          if (!sum) return;
          setVisitBadgeCount(user.role === "client" ? sum.confirmed_count : sum.pending_count);
        })
        .catch(() => {});
    };
    fetchCounts();
    const timer = setInterval(fetchCounts, 15000);
    window.addEventListener("atlas-notifications-updated", fetchCounts);
    return () => {
      clearInterval(timer);
      window.removeEventListener("atlas-notifications-updated", fetchCounts);
    };
  }, [user, location.pathname]);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add("dark");
      localStorage.setItem("atlas_theme", "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem("atlas_theme", "light");
    }
  }, [dark]);

  const navItems = user
    ? [
        { to: "/recherche", label: "Explorer", icon: Compass },
        { to: "/dashboard", label: "Prix au m²", icon: TrendingUp },
        { to: "/favoris-alertes", label: "Alertes & Favoris", icon: BellRing },
        { to: "/visites", label: "Visites", icon: CalendarCheck2 },
        ...(user.role === "agent" || user.role === "admin"
          ? [{ to: "/gestion", label: "Espace Pro", icon: ShieldCheck }]
          : []),
      ]
    : [];

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-500 ${
        scrolled
          ? "bg-gradient-to-r from-[#040814]/96 via-[#0C1938]/96 to-[#040814]/96 backdrop-blur-2xl border-b border-gold-400/45 shadow-[0_16px_48px_-12px_rgba(4,9,24,0.88)]"
          : "bg-gradient-to-r from-[#060C1E]/90 via-[#0F1F44]/86 to-[#060C1E]/90 backdrop-blur-xl border-b border-gold-400/25 shadow-[0_8px_32px_rgba(4,9,24,0.5)]"
      } text-white`}
    >
      {/* Top animated golden filigree line */}
      <div className="h-[2.5px] w-full bg-gradient-to-r from-transparent via-gold-300 to-transparent opacity-85" />

      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-[70px] sm:h-[76px] flex items-center justify-between gap-2 sm:gap-4">
        {/* Luxury Crest Brand */}
        <Link to="/" className="flex items-center gap-3 shrink-0 group">
          <motion.div
            whileHover={shouldReduceMotion ? undefined : { rotate: -4, scale: 1.07 }}
            transition={{ type: "spring", stiffness: 360, damping: 20 }}
            className="relative"
          >
            <div className="absolute -inset-1.5 rounded-2xl bg-gradient-to-br from-gold-300/50 to-amber-600/25 blur-md opacity-60 group-hover:opacity-100 transition duration-500" />
            <div className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-[#FDE68A] via-[#D4AF37] to-[#8B6510] p-[1.5px] shadow-[0_8px_20px_rgba(212,175,55,0.35)]">
              <div className="w-full h-full rounded-[10px] bg-navy-950/25 flex items-center justify-center text-navy-950">
                <Building2 className="w-5 h-5" />
              </div>
            </div>
          </motion.div>
          <div className="leading-none">
            <div className="flex items-baseline">
              <span className="font-display font-bold tracking-tight text-xl sm:text-[1.45rem] text-white">Atlas</span>
              <span className="font-display font-bold tracking-tight text-xl sm:text-[1.45rem] bg-gradient-to-r from-[#FDE68A] via-[#E5C158] to-[#D4AF37] bg-clip-text text-transparent">
                Immo
              </span>
            </div>
            <div className="hidden sm:flex mt-1 items-center gap-1 text-[9px] uppercase tracking-[0.28em] text-gold-300/90 font-semibold">
              <Sparkles className="w-2.5 h-2.5 text-gold-300 animate-pulse" /> Immobilier de Prestige
            </div>
          </div>
        </Link>

        {/* Interactive Sliding Pill Navigation (shown when authenticated) */}
        {user && (
          <nav className="hidden lg:flex items-center gap-1 p-1.5 rounded-2xl bg-white/[0.05] border border-white/12 backdrop-blur-md shadow-inner">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.to;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={`group/nav relative inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                    isActive ? "text-navy-950 font-bold" : "text-slate-200 hover:text-white"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="navbar-active-pill"
                      transition={shouldReduceMotion ? { duration: 0 } : { type: "spring", stiffness: 360, damping: 28 }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#FDE68A] via-[#E5C158] to-[#D4AF37] shadow-[0_6px_22px_rgba(212,175,55,0.45)]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-2">
                    <Icon
                      className={`w-4 h-4 transition-transform duration-300 ${
                        isActive ? "text-navy-950" : "text-gold-300/85 group-hover/nav:scale-110 group-hover/nav:text-gold-300"
                      }`}
                    />
                    <span>{item.label}</span>
                    {item.to === "/favoris-alertes" && unreadAlerts > 0 && (
                      <span
                        aria-label={`${unreadAlerts} alertes non lues`}
                        className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none inline-flex items-center gap-1 ${
                          isActive ? "bg-navy-950 text-gold-300" : "bg-rose-500 text-white shadow"
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current animate-ping opacity-75" />
                        {unreadAlerts}
                      </span>
                    )}
                    {item.to === "/visites" && visitBadgeCount > 0 && (
                      <span
                        aria-label={`${visitBadgeCount} visites`}
                        className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${
                          isActive ? "bg-navy-950 text-gold-300" : "bg-emerald-500 text-white shadow"
                        }`}
                      >
                        {visitBadgeCount}
                      </span>
                    )}
                  </span>
                </NavLink>
              );
            })}
          </nav>
        )}

        {/* Right Interactive Controls */}
        <div className="flex items-center gap-2.5">
          <motion.button
            type="button"
            whileHover={shouldReduceMotion ? undefined : { scale: 1.08, rotate: 12 }}
            whileTap={shouldReduceMotion ? undefined : { scale: 0.92 }}
            onClick={() => setDark((d) => !d)}
            className="p-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 hover:border-gold-400/55 text-slate-200 hover:text-gold-300 transition cursor-pointer"
            title={dark ? "Passer au mode clair" : "Passer au mode sombre"}
            aria-label={dark ? "Passer au mode clair" : "Passer au mode sombre"}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={dark ? "sun" : "moon"}
                initial={shouldReduceMotion ? false : { rotate: -90, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                exit={{ rotate: 90, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="block"
              >
                {dark ? <Sun className="w-4 h-4 text-gold-300" /> : <Moon className="w-4 h-4" />}
              </motion.span>
            </AnimatePresence>
          </motion.button>

          {user ? (
            <div className="hidden sm:flex items-center gap-3 pl-3 border-l border-white/15">
              <div className="flex items-center gap-2.5 px-2.5 py-1 rounded-2xl bg-white/[0.04] border border-white/10">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-gold-300 via-gold-400 to-gold-600 text-navy-950 font-extrabold text-xs flex items-center justify-center shadow">
                  {user.full_name
                    .split(" ")
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase()}
                </div>
                <div className="text-left pr-1">
                  <div className="text-xs font-semibold text-white leading-tight">{user.full_name}</div>
                  <div className="text-[10px] uppercase tracking-widest text-gold-300 font-semibold">{user.role}</div>
                </div>
              </div>
              <motion.button
                type="button"
                whileHover={shouldReduceMotion ? undefined : { scale: 1.06 }}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
                onClick={() => {
                  logout();
                  navigate("/");
                }}
                className="p-2.5 rounded-xl bg-white/[0.06] hover:bg-rose-500/20 border border-white/12 hover:border-rose-400/50 text-slate-300 hover:text-rose-300 transition cursor-pointer"
                title="Déconnexion"
                aria-label="Déconnexion"
              >
                <LogOut className="w-4 h-4" />
              </motion.button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <motion.div whileHover={shouldReduceMotion ? undefined : { y: -1 }}>
                <Link
                  to="/connexion?mode=register"
                  className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.15] border border-white/15 hover:border-gold-400/60 text-slate-100 text-sm font-semibold transition shadow-sm"
                >
                  <UserPlus className="w-4 h-4 text-gold-300" />
                  S&apos;inscrire
                </Link>
              </motion.div>
              <motion.div whileHover={shouldReduceMotion ? undefined : { y: -1, scale: 1.02 }} whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}>
                <Link
                  to="/connexion"
                  className="group relative inline-flex items-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-gradient-to-r from-[#FDE68A] via-[#E5C158] to-[#D4AF37] hover:from-[#FEF3C7] hover:to-[#E5C158] text-navy-950 text-xs sm:text-sm font-bold transition shadow-[0_8px_26px_rgba(212,175,55,0.45)] hover:shadow-[0_10px_32px_rgba(212,175,55,0.65)] overflow-hidden shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span>Connexion</span>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </motion.div>
            </div>
          )}

          {user && (
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="lg:hidden p-2.5 rounded-xl bg-white/[0.07] border border-white/12 text-slate-200 hover:bg-white/15 cursor-pointer"
              aria-label="Menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          )}
        </div>
      </div>

      {/* Mobile Dropdown (authenticated users) */}
      <AnimatePresence>
        {user && mobileOpen && (
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="lg:hidden overflow-hidden px-4 pb-4 pt-2 space-y-1.5 border-t border-gold-500/20 bg-navy-950/95 backdrop-blur-xl"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                      isActive
                        ? "bg-gradient-to-r from-gold-300 to-gold-500 text-navy-950 font-bold"
                        : "text-slate-200 hover:bg-white/10"
                    }`
                  }
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.to === "/favoris-alertes" && unreadAlerts > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                      {unreadAlerts}
                    </span>
                  )}
                  {item.to === "/visites" && visitBadgeCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold">
                      {visitBadgeCount}
                    </span>
                  )}
                </NavLink>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                logout();
                navigate("/");
              }}
              className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-300 hover:bg-rose-500/15 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" /> Déconnexion
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scroll progress gold line */}
      <motion.div
        style={{ scaleX, transformOrigin: "0% 50%" }}
        className="h-[2px] w-full bg-gradient-to-r from-gold-300 via-gold-400 to-gold-600"
      />
    </header>
  );
};
