import React, { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Building2,
  CalendarCheck,
  LogOut,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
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
    return () => clearInterval(timer);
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
        { to: "/recherche", label: "Rechercher", icon: Search },
        { to: "/dashboard", label: "Prix au m²", icon: BarChart3 },
        { to: "/favoris-alertes", label: "Alertes & Favoris", icon: Bell },
        { to: "/visites", label: "Visites", icon: CalendarCheck },
        ...(user.role === "agent" || user.role === "admin"
          ? [{ to: "/gestion", label: "Espace Pro", icon: ShieldCheck }]
          : []),
      ]
    : [];

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-500 ${
        scrolled
          ? "bg-gradient-to-r from-[#050915]/95 via-[#0B1633]/95 to-[#050915]/95 backdrop-blur-2xl border-b border-gold-400/40 shadow-[0_14px_45px_-10px_rgba(5,10,24,0.85)]"
          : "bg-gradient-to-r from-[#060C1E]/85 via-[#0E1B3D]/80 to-[#060C1E]/85 backdrop-blur-xl border-b border-gold-400/20 shadow-[0_8px_30px_rgba(5,10,24,0.45)]"
      } text-white`}
    >
      {/* Top micro gold accent bar */}
      <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-gold-400/70 to-transparent" />

      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-[68px] sm:h-[72px] flex items-center justify-between gap-2 sm:gap-4">
        {/* Luxury Crest Brand */}
        <Link to="/" className="flex items-center gap-2.5 sm:gap-3 shrink-0 group">
          <div className="relative">
            <div className="absolute -inset-1 rounded-2xl bg-gradient-to-br from-gold-300/40 to-amber-600/20 blur-md opacity-60 group-hover:opacity-100 transition duration-500" />
            <div className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-[#FDE68A] via-[#D4AF37] to-[#9A7418] p-[1px] shadow-lg group-hover:scale-105 transition-transform duration-300">
              <div className="w-full h-full rounded-[11px] bg-navy-950/20 flex items-center justify-center text-navy-950">
                <Building2 className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            </div>
          </div>
          <div className="leading-none">
            <div className="flex items-baseline">
              <span className="font-display font-bold tracking-tight text-xl sm:text-[1.4rem] text-white">Atlas</span>
              <span className="font-display font-bold tracking-tight text-xl sm:text-[1.4rem] bg-gradient-to-r from-[#FDE68A] via-[#E5C158] to-[#D4AF37] bg-clip-text text-transparent">
                Immo
              </span>
            </div>
            <div className="hidden sm:flex mt-0.5 items-center gap-1 text-[9px] uppercase tracking-[0.28em] text-gold-300/85 font-semibold">
              <Sparkles className="w-2.5 h-2.5 text-gold-400" /> Immobilier de Prestige
            </div>
          </div>
        </Link>

        {/* Interactive Sliding Pill Navigation (shown only when authenticated) */}
        {user && (
          <nav className="hidden lg:flex items-center gap-1 p-1.5 rounded-2xl bg-white/[0.04] border border-white/10 backdrop-blur-md">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.to;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                    isActive ? "text-navy-950 font-semibold" : "text-slate-200 hover:text-white"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="navbar-active-pill"
                      transition={shouldReduceMotion ? { duration: 0 } : { type: "spring", stiffness: 360, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#F3D98B] via-[#E5C158] to-[#D4AF37] shadow-[0_4px_18px_rgba(212,175,55,0.4)]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <Icon className="w-4 h-4" />
                    {item.label}
                    {item.to === "/favoris-alertes" && unreadAlerts > 0 && (
                      <span
                        aria-label={`${unreadAlerts} alertes non lues`}
                        className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                          isActive ? "bg-navy-950 text-gold-300" : "bg-rose-500 text-white shadow"
                        }`}
                      >
                        {unreadAlerts}
                      </span>
                    )}
                    {item.to === "/visites" && visitBadgeCount > 0 && (
                      <span
                        aria-label={`${visitBadgeCount} visites`}
                        className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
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
            whileHover={shouldReduceMotion ? undefined : { scale: 1.07 }}
            whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
            onClick={() => setDark((d) => !d)}
            className="p-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 hover:border-gold-400/50 text-slate-200 hover:text-gold-300 transition cursor-pointer"
            title={dark ? "Passer au mode clair" : "Passer au mode sombre"}
            aria-label={dark ? "Passer au mode clair" : "Passer au mode sombre"}
          >
            {dark ? <Sun className="w-4 h-4 text-gold-300" /> : <Moon className="w-4 h-4" />}
          </motion.button>

          {user ? (
            <div className="hidden sm:flex items-center gap-3 pl-3 border-l border-white/15">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-gold-300 to-gold-600 text-navy-950 font-bold text-xs flex items-center justify-center shadow">
                  {user.full_name
                    .split(" ")
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase()}
                </div>
                <div className="text-left">
                  <div className="text-xs font-semibold text-white leading-tight">{user.full_name}</div>
                  <div className="text-[10px] uppercase tracking-widest text-gold-300 font-semibold">{user.role}</div>
                </div>
              </div>
              <motion.button
                type="button"
                whileHover={shouldReduceMotion ? undefined : { scale: 1.05 }}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.95 }}
                onClick={() => {
                  logout();
                  navigate("/");
                }}
                className="p-2.5 rounded-xl bg-white/[0.05] hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/40 text-slate-300 hover:text-rose-300 transition cursor-pointer"
                title="Déconnexion"
                aria-label="Déconnexion"
              >
                <LogOut className="w-4 h-4" />
              </motion.button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/connexion?mode=register"
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.13] border border-white/15 hover:border-gold-400/50 text-slate-100 text-sm font-medium transition"
              >
                <UserPlus className="w-4 h-4 text-gold-300" />
                S&apos;inscrire
              </Link>
              <Link
                to="/connexion"
                className="group relative inline-flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-gradient-to-r from-[#F3D98B] via-[#E5C158] to-[#D4AF37] hover:from-[#FDE68A] hover:to-[#E5C158] text-navy-950 text-xs sm:text-sm font-bold transition shadow-[0_6px_24px_rgba(212,175,55,0.42)] hover:shadow-[0_8px_28px_rgba(212,175,55,0.6)] overflow-hidden shrink-0"
              >
                <span>Connexion</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>
          )}

          {user && (
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="lg:hidden p-2.5 rounded-xl bg-white/[0.06] border border-white/10 text-slate-200 hover:bg-white/10 cursor-pointer"
              aria-label="Menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          )}
        </div>
      </div>

      {/* Mobile Dropdown (authenticated users) */}
      {user && mobileOpen && (
        <div className="lg:hidden px-4 pb-4 pt-2 space-y-1.5 border-t border-gold-500/20 bg-navy-950/95 backdrop-blur-xl">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                    isActive
                      ? "bg-gradient-to-r from-gold-400 to-gold-500 text-navy-950 font-bold"
                      : "text-slate-200 hover:bg-white/10"
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                {item.label}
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
            className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-300 hover:bg-rose-500/15 transition"
          >
            <LogOut className="w-4 h-4" /> Déconnexion
          </button>
        </div>
      )}

      {/* Interactive Scroll Progress Gold Line */}
      {!shouldReduceMotion && (
        <motion.div
          style={{ scaleX }}
          className="h-[2px] origin-left bg-gradient-to-r from-gold-300 via-gold-500 to-amber-300"
        />
      )}
    </header>
  );
};
