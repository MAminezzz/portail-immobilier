import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, FileCheck2, PlusCircle, Trash2 } from "lucide-react";
import { apiFetch, formatMad } from "../api";
import { ObservabilityBadge } from "../components/ObservabilityBadge";
import { NeighborhoodSpec, ObservabilityInfo, PropertyItem } from "../types";

export const ManagePortalPage: React.FC = () => {
  const [tab, setTab] = useState<"properties" | "transactions">("properties");
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [propObs, setPropObs] = useState<ObservabilityInfo | null>(null);
  const [neighborhoods, setNeighborhoods] = useState<NeighborhoodSpec[]>([]);
  const [owners, setOwners] = useState<Array<{ id: string; full_name: string }>>([]);
  const [clients, setClients] = useState<Array<{ id: string; full_name: string; email: string }>>([]);
  const [transactions, setTransactions] = useState<Array<{
    id: string;
    property_id: string;
    property_title: string;
    property_status: string;
    client_name: string;
    transaction_type: string;
    amount_mad: number;
    commission_mad: number;
    status: string;
    signed_at: string | null;
  }>>([]);
  const [txObs, setTxObs] = useState<ObservabilityInfo | null>(null);

  // New property form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [txType, setTxType] = useState<"vente" | "location">("vente");
  const [propType, setPropType] = useState("appartement");
  const [priceMad, setPriceMad] = useState("2400000");
  const [surfaceM2, setSurfaceM2] = useState("120");
  const [rooms, setRooms] = useState("4");
  const [bedrooms, setBedrooms] = useState("3");
  const [bathrooms, setBathrooms] = useState("2");
  const [neighborhoodId, setNeighborhoodId] = useState("");
  const [address, setAddress] = useState("Boulevard d'Anfa");
  const [hasPool, setHasPool] = useState(false);
  const [hasParking, setHasParking] = useState(true);
  const [ownerId, setOwnerId] = useState("");
  const [actionObs, setActionObs] = useState<ObservabilityInfo | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Transaction form
  const [txPropId, setTxPropId] = useState("");
  const [txClientId, setTxClientId] = useState("");
  const [txAmount, setTxAmount] = useState("");
  const [txCommission, setTxCommission] = useState("");

  const loadData = () => {
    apiFetch<{ items: PropertyItem[]; observability: ObservabilityInfo }>("/api/properties/manage/mine")
      .then((r) => {
        setProperties(r.items);
        setPropObs(r.observability);
        if (!txPropId && r.items[0]) {
          setTxPropId(r.items[0].id);
          setTxAmount(String(r.items[0].price_mad));
          setTxCommission(String(Math.round(r.items[0].price_mad * 0.025)));
        }
      })
      .catch(() => {});
    apiFetch<{ items: typeof transactions; observability: ObservabilityInfo }>("/api/transactions")
      .then((r) => {
        setTransactions(r.items);
        setTxObs(r.observability);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
    apiFetch<{ items: NeighborhoodSpec[] }>("/api/reference/neighborhoods").then((r) => {
      setNeighborhoods(r.items);
      if (r.items[0]) setNeighborhoodId(r.items[0].id);
    });
    apiFetch<Array<{ id: string; full_name: string }>>("/api/reference/owners").then((r) => {
      setOwners(r);
      if (r[0]) setOwnerId(r[0].id);
    });
    apiFetch<Array<{ id: string; full_name: string; email: string }>>("/api/reference/clients").then((r) => {
      setClients(r);
      if (r[0]) setTxClientId(r[0].id);
    });
  }, []);

  const handleCreateProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const nb = neighborhoods.find((n) => n.id === neighborhoodId);
    if (!nb) return;
    try {
      const res = await apiFetch<PropertyItem & { observability: ObservabilityInfo }>("/api/properties", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          transaction_type: txType,
          property_type: propType,
          price_mad: Number(priceMad),
          surface_m2: Number(surfaceM2),
          rooms: Number(rooms),
          bedrooms: Number(bedrooms),
          bathrooms: Number(bathrooms),
          city: nb.city,
          neighborhood_id: nb.id,
          address: `${address}, ${nb.name}, ${nb.city}`,
          latitude: nb.center_lat,
          longitude: nb.center_lon,
          has_pool: hasPool,
          has_parking: hasParking,
          owner_id: ownerId || undefined,
        }),
      });
      setActionObs(res.observability);
      setFeedback(`Bien créé dans PostgreSQL + événement Outbox émis (${res.reference_code}). Le worker va l'indexer dans ES et déclencher le Percolator !`);
      setTitle("");
      setDescription("");
      loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Erreur de création");
    }
  };

  const handleDeleteProperty = async (id: string) => {
    const res = await apiFetch<{ observability: ObservabilityInfo }>(`/api/properties/${id}`, { method: "DELETE" });
    setActionObs(res.observability);
    loadData();
  };

  const handleCreateTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const prop = properties.find((p) => p.id === txPropId);
    try {
      const res = await apiFetch<{ id: string; observability: ObservabilityInfo }>("/api/transactions", {
        method: "POST",
        body: JSON.stringify({
          property_id: txPropId,
          client_id: txClientId,
          transaction_type: prop?.transaction_type || "vente",
          amount_mad: Number(txAmount),
          commission_mad: Number(txCommission || 0),
          notes: "Transaction initiée depuis l'espace Agent/Admin",
        }),
      });
      setActionObs(res.observability);
      setFeedback("Transaction créée (bien passé au statut réservé + Outbox).");
      loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Erreur transaction");
    }
  };

  const updateTxStatus = async (id: string, status: string) => {
    try {
      const res = await apiFetch<{ observability: ObservabilityInfo }>(`/api/transactions/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setActionObs(res.observability);
      loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Erreur");
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Espace Gestion (Agent / Admin)</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Toutes les écritures passent par PostgreSQL + table Outbox dans la même transaction ACID.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-white dark:bg-navy-800">
          <button
            type="button"
            onClick={() => setTab("properties")}
            className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === "properties" ? "bg-navy-900 text-gold-400" : ""}`}
          >
            Biens immobiliers
          </button>
          <button
            type="button"
            onClick={() => setTab("transactions")}
            className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === "transactions" ? "bg-navy-900 text-gold-400" : ""}`}
          >
            Transactions ({transactions.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-sm space-y-2">
          <div>{feedback}</div>
          {actionObs && <ObservabilityBadge data={actionObs} label="Mutation ACID" />}
        </div>
      )}

      {tab === "properties" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateProperty}
            className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 space-y-3 text-sm"
          >
            <h2 className="font-bold text-lg flex items-center gap-2 text-slate-900 dark:text-white">
              <PlusCircle className="w-5 h-5 text-gold-500" /> Publier une annonce
            </h2>
            <input
              type="text"
              required
              minLength={5}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Titre (ex: Appartement standing à vendre à Anfa)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
            />
            <textarea
              required
              minLength={10}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description détaillée du bien..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={txType}
                onChange={(e) => setTxType(e.target.value as "vente" | "location")}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
              >
                <option value="vente">Vente</option>
                <option value="location">Location</option>
              </select>
              <select
                value={propType}
                onChange={(e) => setPropType(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
              >
                {["appartement", "villa", "riad", "duplex", "studio", "bureau", "terrain"].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                value={priceMad}
                onChange={(e) => setPriceMad(e.target.value)}
                placeholder="Prix MAD"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
              />
              <input
                type="number"
                required
                value={surfaceM2}
                onChange={(e) => setSurfaceM2(e.target.value)}
                placeholder="Surface m²"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input type="number" value={rooms} onChange={(e) => setRooms(e.target.value)} placeholder="Pièces" className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700" />
              <input type="number" value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} placeholder="Chambres" className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700" />
              <input type="number" value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} placeholder="SDB" className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700" />
            </div>
            <select
              value={neighborhoodId}
              onChange={(e) => setNeighborhoodId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
            >
              {neighborhoods.map((n) => (
                <option key={n.id} value={n.id}>{n.city} — {n.name}</option>
              ))}
            </select>
            <select
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
            >
              {owners.map((o) => (
                <option key={o.id} value={o.id}>Propriétaire : {o.full_name}</option>
              ))}
            </select>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Adresse"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
            />
            <div className="flex gap-4 text-xs">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={hasPool} onChange={(e) => setHasPool(e.target.checked)} className="accent-gold-500" /> Piscine
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={hasParking} onChange={(e) => setHasParking(e.target.checked)} className="accent-gold-500" /> Parking
              </label>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 font-bold">
              Enregistrer (PG + Outbox)
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <ObservabilityBadge data={propObs} label="Liste PostgreSQL" />
            <div className="space-y-2.5">
              {properties.map((p) => (
                <div key={p.id} className="p-4 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <Link to={`/biens/${p.id}`} className="font-bold text-slate-900 dark:text-white hover:text-gold-500 truncate block">
                      {p.title}
                    </Link>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {p.reference_code} · {p.neighborhood}, {p.city} · {formatMad(p.price_mad, p.transaction_type)} ·{" "}
                      <span className="font-semibold capitalize">{p.status}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteProperty(p.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                    title="Supprimer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateTransaction}
            className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 space-y-3 text-sm"
          >
            <h2 className="font-bold text-lg flex items-center gap-2 text-slate-900 dark:text-white">
              <FileCheck2 className="w-5 h-5 text-gold-500" /> Nouvelle transaction
            </h2>
            <select
              value={txPropId}
              onChange={(e) => {
                setTxPropId(e.target.value);
                const p = properties.find((x) => x.id === e.target.value);
                if (p) {
                  setTxAmount(String(p.price_mad));
                  setTxCommission(String(Math.round(p.price_mad * 0.025)));
                }
              }}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
            >
              {properties.filter((p) => p.status === "disponible").map((p) => (
                <option key={p.id} value={p.id}>{p.reference_code} — {p.title}</option>
              ))}
            </select>
            <select
              value={txClientId}
              onChange={(e) => setTxClientId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.full_name} ({c.email})</option>
              ))}
            </select>
            <input
              type="number"
              required
              value={txAmount}
              onChange={(e) => setTxAmount(e.target.value)}
              placeholder="Montant MAD"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
            />
            <input
              type="number"
              required
              value={txCommission}
              onChange={(e) => setTxCommission(e.target.value)}
              placeholder="Commission MAD"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 font-bold">
              Initier la transaction
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <ObservabilityBadge data={txObs} label="Transactions PostgreSQL" />
            <div className="space-y-2.5">
              {transactions.map((t) => (
                <div key={t.id} className="p-4 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white">{t.property_title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Client : {t.client_name} · {formatMad(t.amount_mad, t.transaction_type)} · Statut bien :{" "}
                      <span className="font-semibold">{t.property_status}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-navy-900 capitalize">
                      {t.status}
                    </span>
                    {t.status === "en_cours" && (
                      <>
                        <button
                          type="button"
                          onClick={() => updateTxStatus(t.id, "finalisee")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Finaliser
                        </button>
                        <button
                          type="button"
                          onClick={() => updateTxStatus(t.id, "annulee")}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-600 text-xs font-semibold"
                        >
                          Annuler
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
