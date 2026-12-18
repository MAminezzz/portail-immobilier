import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CalendarCheck2, CheckCheck, Heart, Mail, Sparkles, Trash2, XCircle } from "lucide-react";
import { apiFetch, formatMad } from "../api";
import { PropertyCard } from "../components/PropertyCard";
import { PropertyItem } from "../types";

function formatSearchCriteriaPills(c: Record<string, unknown>): string[] {
  const pills: string[] = [];
  if (typeof c.city === "string" && c.city) pills.push(c.city);
  if (typeof c.neighborhood === "string" && c.neighborhood) pills.push(c.neighborhood);
  if (typeof c.transaction_type === "string" && c.transaction_type) {
    pills.push(c.transaction_type === "vente" ? "Achat (Vente)" : "Location");
  }
  if (typeof c.property_type === "string" && c.property_type) {
    pills.push(c.property_type.charAt(0).toUpperCase() + c.property_type.slice(1));
  }
  if (typeof c.min_price === "number" && c.min_price > 0) {
    pills.push(`≥ ${c.min_price.toLocaleString("fr-MA")} MAD`);
  }
  if (typeof c.max_price === "number" && c.max_price > 0) {
    pills.push(`≤ ${c.max_price.toLocaleString("fr-MA")} MAD`);
  }
  if (typeof c.min_surface === "number" && c.min_surface > 0) pills.push(`≥ ${c.min_surface} m²`);
  if (typeof c.min_rooms === "number" && c.min_rooms > 0) pills.push(`${c.min_rooms}+ pièces`);
  if (c.has_pool) pills.push("Piscine");
  if (c.has_garden) pills.push("Jardin");
  if (c.has_parking) pills.push("Parking");
  if (typeof c.radius_km === "number" && c.radius_km > 0) pills.push(`Rayon ${c.radius_km} km`);
  if (Array.isArray(c.polygon) && c.polygon.length >= 3) pills.push("Zone personnalisée");
  if (typeof c.q === "string" && c.q) pills.push(`« ${c.q} »`);
  return pills.length > 0 ? pills : ["Tous critères"];
}

function buildSearchUrl(c: Record<string, unknown>): string {
  const params = new URLSearchParams();
  if (typeof c.city === "string" && c.city) params.set("city", c.city);
  if (typeof c.transaction_type === "string" && c.transaction_type) params.set("transaction_type", c.transaction_type);
  if (typeof c.property_type === "string" && c.property_type) params.set("property_type", c.property_type);
  if (typeof c.max_price === "number") params.set("max_price", String(c.max_price));
  if (typeof c.q === "string" && c.q) params.set("q", c.q);
  const qs = params.toString();
  return qs ? `/recherche?${qs}` : "/recherche";
}

export const FavoritesAlertsPage: React.FC = () => {
  const [favorites, setFavorites] = useState<Array<{ property: PropertyItem }>>([]);
  const [searches, setSearches] = useState<
    Array<{ id: string; name: string; criteria: Record<string, unknown>; is_active: boolean; email_alerts: boolean }>
  >([]);
  const [alerts, setAlerts] = useState<
    Array<{
      id: string;
      saved_search_name: string;
      property_id: string;
      property_title: string;
      property_city: string;
      property_neighborhood: string;
      price_mad: number;
      transaction_type: string;
      is_read: boolean;
      email_sent_at: string | null;
      created_at: string;
    }>
  >([]);

  const [notifications, setNotifications] = useState<
    Array<{
      id: string;
      kind: string;
      title: string;
      message: string;
      property_id: string | null;
      visit_id: string | null;
      email_sent_at: string | null;
      is_read: boolean;
      created_at: string;
    }>
  >([]);

  const loadAll = () => {
    apiFetch<{ items: Array<{ property: PropertyItem }> }>("/api/favorites")
      .then((r) => setFavorites(r.items))
      .catch(() => {});
    apiFetch<{ items: typeof searches }>("/api/saved-searches")
      .then((r) => setSearches(r.items))
      .catch(() => {});
    apiFetch<{ items: typeof alerts; notifications?: typeof notifications }>("/api/alerts")
      .then((r) => {
        setAlerts(r.items || []);
        setNotifications(r.notifications || []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, []);

  const removeFav = async (propId: string) => {
    await apiFetch(`/api/favorites/${propId}`, { method: "DELETE" });
    loadAll();
  };

  const toggleSearch = async (id: string) => {
    await apiFetch(`/api/saved-searches/${id}/toggle`, { method: "PATCH" });
    loadAll();
  };

  const deleteSearch = async (id: string) => {
    await apiFetch(`/api/saved-searches/${id}`, { method: "DELETE" });
    loadAll();
  };

  const markRead = async (alertId: string) => {
    await apiFetch(`/api/alerts/${alertId}/read`, { method: "PATCH" });
    window.dispatchEvent(new Event("atlas-notifications-updated"));
    loadAll();
  };

  const markNotificationRead = async (notifId: string) => {
    await apiFetch(`/api/alerts/notifications/${notifId}/read`, { method: "PATCH" });
    window.dispatchEvent(new Event("atlas-notifications-updated"));
    loadAll();
  };

  const markAllRead = async () => {
    await apiFetch("/api/alerts/read-all", { method: "POST" });
    window.dispatchEvent(new Event("atlas-notifications-updated"));
    loadAll();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Alerts section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-600 dark:text-gold-400">
              Notifications personnalisées
            </span>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-navy-900 dark:text-white flex items-center gap-2.5">
              <Bell className="w-6 h-6 text-gold-500" /> Mes Alertes Immobilières
            </h1>
          </div>
          {(alerts.some((a) => !a.is_read) || notifications.some((n) => !n.is_read)) && (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/30 text-xs font-semibold hover:border-gold-500 transition cursor-pointer"
            >
              <CheckCheck className="w-4 h-4 text-gold-500" /> Tout marquer lu
            </button>
          )}
        </div>

        {notifications.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-navy-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-gold-500" /> Notifications compte &amp; suivi des visites ({notifications.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {notifications.map((n) => {
                const isConfirmed = n.kind === "visit_confirmed";
                const isCancelled = n.kind === "visit_cancelled";
                const isWelcome = n.kind === "welcome";
                return (
                  <div
                    key={n.id}
                    className={`p-4 rounded-2xl border transition flex flex-col justify-between gap-2 ${
                      n.is_read
                        ? "bg-ivory-50 dark:bg-navy-800 border-ivory-300 dark:border-slate-700"
                        : isCancelled
                          ? "bg-rose-500/10 border-rose-500/50 shadow-sm"
                          : isConfirmed
                            ? "bg-emerald-500/10 border-emerald-500/50 shadow-sm"
                            : "bg-gold-500/10 border-gold-500/60 shadow-sm"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 font-bold ${
                          isCancelled
                            ? "text-rose-600 dark:text-rose-400"
                            : isConfirmed
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-gold-600 dark:text-gold-400"
                        }`}
                      >
                        {isCancelled ? (
                          <XCircle className="w-3.5 h-3.5" />
                        ) : isWelcome ? (
                          <Sparkles className="w-3.5 h-3.5" />
                        ) : (
                          <CalendarCheck2 className="w-3.5 h-3.5" />
                        )}
                        {isWelcome
                          ? "Bienvenue"
                          : isConfirmed
                            ? "Visite acceptée"
                            : isCancelled
                              ? "Visite annulée"
                              : "Réservation de visite"}
                      </span>
                      <div className="flex items-center gap-2">
                        {n.email_sent_at && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                            <Mail className="w-3.5 h-3.5" /> E-mail envoyé
                          </span>
                        )}
                        {!n.is_read && (
                          <button
                            type="button"
                            onClick={() => markNotificationRead(n.id)}
                            className="px-2 py-0.5 rounded-full bg-gold-500 text-navy-950 font-semibold text-[10px] cursor-pointer"
                          >
                            Marquer lu
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="font-display font-bold text-sm text-navy-900 dark:text-white">{n.title}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{n.message}</p>
                    <div className="flex items-center gap-3 text-xs pt-1">
                      {n.visit_id && (
                        <Link to="/visites" className="font-semibold text-gold-600 dark:text-gold-400 hover:underline">
                          Voir mes visites →
                        </Link>
                      )}
                      {n.property_id && (
                        <Link
                          to={`/biens/${n.property_id}`}
                          className="font-semibold text-navy-700 dark:text-slate-300 hover:underline"
                        >
                          Fiche du bien →
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="p-5 rounded-2xl bg-gradient-to-r from-navy-900 via-navy-800 to-navy-900 text-white border border-gold-500/35 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs shadow-lg">
          <div className="flex items-start gap-2.5">
            <span className="w-6 h-6 rounded-full bg-gold-500 text-navy-950 font-extrabold flex items-center justify-center shrink-0">
              1
            </span>
            <div>
              <div className="font-bold text-gold-300">Sauvegardez vos critères</div>
              <p className="text-slate-300 mt-0.5 leading-relaxed">
                Depuis <Link to="/recherche" className="underline text-gold-200">Explorer</Link>, filtrez par ville, budget, rayon ou polygone sur la carte puis cliquez sur <strong>« Créer une alerte »</strong>.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="w-6 h-6 rounded-full bg-gold-500 text-navy-950 font-extrabold flex items-center justify-center shrink-0">
              2
            </span>
            <div>
              <div className="font-bold text-gold-300">Veille automatique en direct</div>
              <p className="text-slate-300 mt-0.5 leading-relaxed">
                À chaque nouvelle publication par un conseiller, notre moteur vérifie instantanément toutes vos recherches actives sans aucun doublon.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="w-6 h-6 rounded-full bg-gold-500 text-navy-950 font-extrabold flex items-center justify-center shrink-0">
              3
            </span>
            <div>
              <div className="font-bold text-gold-300">Notification &amp; E-mail client</div>
              <p className="text-slate-300 mt-0.5 leading-relaxed">
                Vous recevez un badge rouge ici-même ainsi qu&apos;un e-mail automatique sur votre adresse d&apos;inscription dès qu&apos;un bien correspond.
              </p>
            </div>
          </div>
        </div>

        {alerts.length === 0 ? (
          <div className="p-6 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 text-sm text-slate-600 dark:text-slate-300">
            Aucune alerte déclenchée pour l&apos;instant. Dès qu&apos;un nouveau bien correspond à l&apos;une de vos
            recherches sauvegardées ci-dessous, vous recevez automatiquement une alerte ici et un e-mail.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {alerts.map((a) => (
              <div
                key={a.id}
                className={`p-4 rounded-2xl border transition flex flex-col justify-between gap-2 ${
                  a.is_read
                    ? "bg-ivory-50 dark:bg-navy-800 border-ivory-300 dark:border-slate-700"
                    : "bg-gold-500/10 border-gold-500/60 shadow-sm"
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-gold-600 dark:text-gold-400">{a.saved_search_name}</span>
                  <div className="flex items-center gap-2">
                    {a.email_sent_at && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <Mail className="w-3.5 h-3.5" /> E-mail envoyé
                      </span>
                    )}
                    {!a.is_read && (
                      <button
                        type="button"
                        onClick={() => markRead(a.id)}
                        className="px-2 py-0.5 rounded-full bg-gold-500 text-navy-950 font-semibold text-[10px] cursor-pointer"
                      >
                        Marquer lu
                      </button>
                    )}
                  </div>
                </div>
                <Link
                  to={`/biens/${a.property_id}`}
                  onClick={() => {
                    if (!a.is_read) markRead(a.id);
                  }}
                  className="font-display font-bold text-base text-navy-900 dark:text-white hover:text-gold-600 dark:hover:text-gold-400"
                >
                  {a.property_title}
                </Link>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {a.property_neighborhood}, {a.property_city} · {formatMad(a.price_mad, a.transaction_type)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Saved searches */}
      <section className="space-y-4">
        <h2 className="font-display text-xl sm:text-2xl font-bold text-navy-900 dark:text-white">
          Mes recherches sauvegardées ({searches.length})
        </h2>
        {searches.length === 0 ? (
          <div className="p-6 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 text-sm text-slate-600 dark:text-slate-300">
            Aucune recherche sauvegardée. Rendez-vous sur la page{" "}
            <Link to="/recherche" className="text-gold-600 dark:text-gold-400 font-semibold hover:underline">
              Rechercher
            </Link>{" "}
            et cliquez sur « Créer une alerte ».
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {searches.map((s) => (
              <div
                key={s.id}
                className="p-4 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 space-y-2.5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-sm text-navy-900 dark:text-white">{s.name}</div>
                  <button
                    type="button"
                    onClick={() => deleteSearch(s.id)}
                    className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    aria-label="Supprimer cette recherche sauvegardée"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 min-h-[44px] content-start">
                  {formatSearchCriteriaPills(s.criteria).map((pill) => (
                    <span
                      key={pill}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                    >
                      {pill}
                    </span>
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs pt-1 border-t border-ivory-200 dark:border-slate-700/70">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleSearch(s.id)}
                      className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                        s.is_active ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {s.is_active ? "Active" : "En pause"}
                    </button>
                    <span className="text-slate-500 dark:text-slate-400">
                      {s.email_alerts ? "E-mail + In-app" : "In-app"}
                    </span>
                  </div>
                  <Link
                    to={buildSearchUrl(s.criteria)}
                    className="font-semibold text-gold-600 dark:text-gold-400 hover:underline"
                  >
                    Voir →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Favorites */}
      <section className="space-y-4">
        <h2 className="font-display text-xl sm:text-2xl font-bold text-navy-900 dark:text-white flex items-center gap-2">
          <Heart className="w-5 h-5 text-rose-500" /> Mes favoris ({favorites.length})
        </h2>
        {favorites.length === 0 ? (
          <div className="p-6 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 text-sm text-slate-600 dark:text-slate-300">
            Vous n&apos;avez pas encore ajouté de bien en favori.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {favorites.map((f) => (
              <PropertyCard
                key={f.property.id}
                property={f.property}
                isFavorite
                onToggleFavorite={removeFav}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
