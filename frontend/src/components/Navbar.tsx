import React, { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bell,
  Building2,
  CalendarCheck,
  LogOut,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  UserCircle,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [dark, setDark] = useState(() => localStorage.getItem("atlas_theme") === "dark");
  const [mobileOpen, setMobileOpen] = useState(false);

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

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
      isActive
        ? "bg-gold-500/20 text-gold-400 border border-gold-500/40"
        : "text-slate-200 hover:text-white hover:bg-white/10"
    }`;

  return (
    <header className="sticky top-0 z-40 bg-navy-950/90 backdrop-blur-xl border-b border-gold-500/25 text-white shadow-[0_8px_30px_rgba(7,12,27,0.45)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-gold-300 via-gold-400 to-gold-600 flex items-center justify-center text-navy-950 font-bold shadow-md group-hover:scale-105 transition-transform">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <span className="font-display font-bold tracking-tight text-xl text-white">Atlas</span>
            <span className="font-display font-bold tracking-tight text-xl text-gold-400">Immo</span>
          </div>
        </Link>

        <nav className="hidden lg:flex items-center gap-1">
          <NavLink to="/recherche" className={linkClass}>
            <Search className="w-4 h-4" /> Rechercher
          </NavLink>
          <NavLink to="/dashboard" className={linkClass}>
            <BarChart3 className="w-4 h-4" /> Prix au m²
          </NavLink>
          {user && (
            <>
              <NavLink to="/favoris-alertes" className={linkClass}>
                <Bell className="w-4 h-4" /> Alertes &amp; Favoris
              </NavLink>
              <NavLink to="/visites" className={linkClass}>
                <CalendarCheck className="w-4 h-4" /> Visites
              </NavLink>
            </>
          )}
          {user && (user.role === "agent" || user.role === "admin") && (
            <NavLink to="/gestion" className={linkClass}>
              <ShieldCheck className="w-4 h-4" /> Espace Pro
            </NavLink>
          )}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            className="p-2 rounded-lg text-slate-300 hover:text-gold-400 hover:bg-white/10 transition cursor-pointer"
            title={dark ? "Passer au mode clair" : "Passer au mode sombre"}
          >
            {dark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>

          {user ? (
            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-white/15">
              <div className="text-right">
                <div className="text-xs font-semibold text-white leading-tight">{user.full_name}</div>
                <div className="text-[10px] uppercase tracking-wider text-gold-400">{user.role}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate("/");
                }}
                className="p-2 rounded-lg text-slate-300 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                title="Déconnexion"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/connexion"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 text-sm font-semibold transition shadow"
            >
              <UserCircle className="w-4 h-4" /> Connexion
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            className="lg:hidden p-2 rounded-lg text-slate-200 hover:bg-white/10 cursor-pointer"
            aria-label="Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden px-4 pb-4 space-y-1 border-t border-white/10 bg-navy-950">
          <NavLink to="/recherche" onClick={() => setMobileOpen(false)} className={linkClass}>
            Rechercher
          </NavLink>
          <NavLink to="/dashboard" onClick={() => setMobileOpen(false)} className={linkClass}>
            Prix au m²
          </NavLink>
          {user && (
            <>
              <NavLink to="/favoris-alertes" onClick={() => setMobileOpen(false)} className={linkClass}>
                Alertes &amp; Favoris
              </NavLink>
              <NavLink to="/visites" onClick={() => setMobileOpen(false)} className={linkClass}>
                Visites
              </NavLink>
            </>
          )}
          {user && (user.role === "agent" || user.role === "admin") && (
            <NavLink to="/gestion" onClick={() => setMobileOpen(false)} className={linkClass}>
              Espace Pro
            </NavLink>
          )}
        </div>
      )}
    </header>
  );
};
