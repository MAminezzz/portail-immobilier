import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Archive,
  Building2,
  CalendarCheck,
  CheckCircle,
  CheckCircle2,
  Edit3,
  FileCheck2,
  ImagePlus,
  PlusCircle,
  RotateCcw,
  Shield,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { apiFetch, assetUrl, formatMad } from "../api";
import { useAuth } from "../context/AuthContext";
import { NeighborhoodSpec, PropertyItem } from "../types";

const PRESET_PHOTOS = [
  "/images/hero-villa-anfa.jpg",
  "/images/hero-salon-rabat.jpg",
  "/images/hero-riad-marrakech.jpg",
  "/images/hero-villa-tanger.jpg",
  "/images/gal-salon-luxe.jpg",
  "/images/gal-cuisine-design.jpg",
  "/images/gal-suite-parentale.jpg",
  "/images/gal-terrasse-piscine.jpg",
];

interface OwnerItem {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  owner_type: "particulier" | "promoteur" | "entreprise";
  city: string;
}

interface AgencyItem {
  id: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  email: string;
}

interface AgentItem {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  license_number: string;
  specialty: string;
  agency_id: string;
  agency_name: string;
  city: string;
}

interface VisitItem {
  id: string;
  property_id: string;
  property_title: string;
  property_city: string;
  property_neighborhood: string;
  agent_name: string;
  client_name: string;
  scheduled_start: string;
  scheduled_end: string;
  status: string;
}

export const ManagePortalPage: React.FC = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState<"properties" | "owners" | "transactions" | "visits" | "admin">("properties");
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<NeighborhoodSpec[]>([]);
  const [owners, setOwners] = useState<OwnerItem[]>([]);
  const [clients, setClients] = useState<Array<{ id: string; full_name: string; email: string }>>([]);
  const [agencies, setAgencies] = useState<AgencyItem[]>([]);
  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [visits, setVisits] = useState<VisitItem[]>([]);
  const [transactions, setTransactions] = useState<
    Array<{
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
    }>
  >([]);

  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Property create / edit state
  const [editingPropertyId, setEditingPropertyId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [txType, setTxType] = useState<"vente" | "location">("vente");
  const [propType, setPropType] = useState("appartement");
  const [propStatus, setPropStatus] = useState("disponible");
  const [priceMad, setPriceMad] = useState("2400000");
  const [surfaceM2, setSurfaceM2] = useState("120");
  const [rooms, setRooms] = useState("4");
  const [bedrooms, setBedrooms] = useState("3");
  const [bathrooms, setBathrooms] = useState("2");
  const [neighborhoodId, setNeighborhoodId] = useState("");
  const [address, setAddress] = useState("Boulevard d'Anfa");
  const [hasPool, setHasPool] = useState(false);
  const [hasParking, setHasParking] = useState(true);
  const [hasGarden, setHasGarden] = useState(false);
  const [hasElevator, setHasElevator] = useState(false);
  const [ownerId, setOwnerId] = useState("");
  const [photos, setPhotos] = useState<string[]>([PRESET_PHOTOS[0], PRESET_PHOTOS[4]]);
  const [customPhotoUrl, setCustomPhotoUrl] = useState("");

  // Owner create / edit state
  const [editingOwnerId, setEditingOwnerId] = useState<string | null>(null);
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("+212 6");
  const [ownerType, setOwnerType] = useState<"particulier" | "promoteur" | "entreprise">("particulier");
  const [ownerCity, setOwnerCity] = useState("Casablanca");

  // Transaction form state
  const [txPropId, setTxPropId] = useState("");
  const [txClientId, setTxClientId] = useState("");
  const [txAmount, setTxAmount] = useState("");
  const [txCommission, setTxCommission] = useState("");

  // Admin: Agency form
  const [agencyName, setAgencyName] = useState("");
  const [agencyCity, setAgencyCity] = useState("Casablanca");
  const [agencyAddress, setAgencyAddress] = useState("");
  const [agencyPhone, setAgencyPhone] = useState("+212 522 ");
  const [agencyEmail, setAgencyEmail] = useState("");

  // Admin: Agent form
  const [agentName, setAgentName] = useState("");
  const [agentEmail, setAgentEmail] = useState("");
  const [agentPassword, setAgentPassword] = useState("AtlasAgent2026!");
  const [agentPhone, setAgentPhone] = useState("+212 6");
  const [agentAgencyId, setAgentAgencyId] = useState("");
  const [agentLicense, setAgentLicense] = useState("LIC-MA-");
  const [agentSpecialty, setAgentSpecialty] = useState("Résidentiel Luxe");

  const loadData = () => {
    apiFetch<{ items: PropertyItem[] }>("/api/properties/manage/mine")
      .then((r) => {
        setProperties(r.items);
        const firstAvail = r.items.find((x) => x.status === "disponible") || r.items[0];
        if (!txPropId && firstAvail) {
          setTxPropId(firstAvail.id);
          setTxAmount(String(firstAvail.price_mad));
          setTxCommission(String(Math.round(firstAvail.price_mad * 0.025)));
        }
      })
      .catch(() => {});

    apiFetch<{ items: typeof transactions }>("/api/transactions")
      .then((r) => setTransactions(r.items))
      .catch(() => {});

    apiFetch<{ items: VisitItem[] }>("/api/visits")
      .then((r) => setVisits(r.items))
      .catch(() => {});

    apiFetch<OwnerItem[]>("/api/reference/owners")
      .then((r) => {
        setOwners(r);
        if (!ownerId && r[0]) setOwnerId(r[0].id);
      })
      .catch(() => {});

    apiFetch<AgencyItem[]>("/api/reference/agencies")
      .then((r) => {
        setAgencies(r);
        if (!agentAgencyId && r[0]) setAgentAgencyId(r[0].id);
      })
      .catch(() => {});

    apiFetch<AgentItem[]>("/api/reference/agents")
      .then(setAgents)
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
    apiFetch<{ items: NeighborhoodSpec[] }>("/api/reference/neighborhoods").then((r) => {
      setNeighborhoods(r.items);
      if (r.items[0]) setNeighborhoodId(r.items[0].id);
    });
    apiFetch<Array<{ id: string; full_name: string; email: string }>>("/api/reference/clients").then((r) => {
      setClients(r);
      if (r[0]) setTxClientId(r[0].id);
    });
  }, []);

  const resetPropertyForm = () => {
    setEditingPropertyId(null);
    setTitle("");
    setDescription("");
    setTxType("vente");
    setPropType("appartement");
    setPropStatus("disponible");
    setPriceMad("2400000");
    setSurfaceM2("120");
    setRooms("4");
    setBedrooms("3");
    setBathrooms("2");
    setAddress("Boulevard d'Anfa");
    setHasPool(false);
    setHasParking(true);
    setHasGarden(false);
    setHasElevator(false);
    setPhotos([PRESET_PHOTOS[0], PRESET_PHOTOS[4]]);
  };

  const startEditProperty = (p: PropertyItem) => {
    setEditingPropertyId(p.id);
    setTitle(p.title);
    setDescription(p.description);
    setTxType(p.transaction_type);
    setPropType(p.property_type);
    setPropStatus(p.status);
    setPriceMad(String(p.price_mad));
    setSurfaceM2(String(p.surface_m2));
    setRooms(String(p.rooms));
    setBedrooms(String(p.bedrooms));
    setBathrooms(String(p.bathrooms));
    setNeighborhoodId(p.neighborhood_id);
    setAddress(p.address);
    setHasPool(p.has_pool);
    setHasParking(p.has_parking);
    setHasGarden(p.has_garden);
    setHasElevator(p.has_elevator);
    setPhotos(p.images && p.images.length > 0 ? p.images : [PRESET_PHOTOS[0]]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const togglePresetPhoto = (url: string) => {
    setPhotos((prev) => (prev.includes(url) ? prev.filter((x) => x !== url) : [...prev, url]));
  };

  const addCustomPhoto = () => {
    const clean = customPhotoUrl.trim();
    if (!clean) return;
    if (!photos.includes(clean)) setPhotos((prev) => [...prev, clean]);
    setCustomPhotoUrl("");
  };

  const handleSaveProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const nb = neighborhoods.find((n) => n.id === neighborhoodId);
    if (!nb) return;

    try {
      if (editingPropertyId) {
        const res = await apiFetch<PropertyItem>(`/api/properties/${editingPropertyId}`, {
          method: "PUT",
          body: JSON.stringify({
            title,
            description,
            transaction_type: txType,
            property_type: propType,
            status: propStatus,
            price_mad: Number(priceMad),
            surface_m2: Number(surfaceM2),
            rooms: Number(rooms),
            bedrooms: Number(bedrooms),
            bathrooms: Number(bathrooms),
            neighborhood_id: nb.id,
            address,
            latitude: nb.center_lat,
            longitude: nb.center_lon,
            has_pool: hasPool,
            has_parking: hasParking,
            has_garden: hasGarden,
            has_elevator: hasElevator,
            images: photos,
            owner_id: ownerId || undefined,
          }),
        });
        setFeedback({ type: "ok", text: `Annonce ${res.reference_code} mise à jour avec succès.` });
        resetPropertyForm();
      } else {
        const res = await apiFetch<PropertyItem>("/api/properties", {
          method: "POST",
          body: JSON.stringify({
            title,
            description,
            transaction_type: txType,
            property_type: propType,
            status: propStatus,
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
            has_garden: hasGarden,
            has_elevator: hasElevator,
            images: photos,
            owner_id: ownerId || undefined,
          }),
        });
        setFeedback({ type: "ok", text: `Annonce publiée avec succès (${res.reference_code}).` });
        resetPropertyForm();
      }
      loadData();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Erreur d'enregistrement" });
    }
  };

  const handleToggleArchiveProperty = async (p: PropertyItem) => {
    const nextStatus = p.status === "archive" ? "disponible" : "archive";
    try {
      await apiFetch(`/api/properties/${p.id}`, {
        method: "PUT",
        body: JSON.stringify({ status: nextStatus }),
      });
      setFeedback({
        type: "ok",
        text:
          nextStatus === "archive"
            ? `Annonce ${p.reference_code} archivée (retirée de la recherche publique).`
            : `Annonce ${p.reference_code} republiée et visible dans la recherche.`,
      });
      loadData();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Erreur de mise à jour" });
    }
  };

  const handleDeleteProperty = async (id: string) => {
    try {
      await apiFetch(`/api/properties/${id}`, { method: "DELETE" });
      setFeedback({ type: "ok", text: "Bien supprimé." });
      loadData();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Erreur de suppression" });
    }
  };

  const handleSaveOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      if (editingOwnerId) {
        await apiFetch(`/api/reference/owners/${editingOwnerId}`, {
          method: "PUT",
          body: JSON.stringify({
            full_name: ownerName,
            email: ownerEmail,
            phone: ownerPhone,
            owner_type: ownerType,
            city: ownerCity,
          }),
        });
        setFeedback({ type: "ok", text: "Propriétaire mis à jour." });
      } else {
        await apiFetch("/api/reference/owners", {
          method: "POST",
          body: JSON.stringify({
            full_name: ownerName,
            email: ownerEmail,
            phone: ownerPhone,
            owner_type: ownerType,
            city: ownerCity,
          }),
        });
        setFeedback({ type: "ok", text: "Propriétaire enregistré." });
      }
      setEditingOwnerId(null);
      setOwnerName("");
      setOwnerEmail("");
      setOwnerPhone("+212 6");
      loadData();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Erreur propriétaire" });
    }
  };

  const handleDeleteOwner = async (id: string) => {
    try {
      await apiFetch(`/api/reference/owners/${id}`, { method: "DELETE" });
      setFeedback({ type: "ok", text: "Propriétaire supprimé." });
      loadData();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Impossible de supprimer ce propriétaire" });
    }
  };

  const handleCreateTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const prop = properties.find((p) => p.id === txPropId);
    try {
      await apiFetch<{ id: string }>("/api/transactions", {
        method: "POST",
        body: JSON.stringify({
          property_id: txPropId,
          client_id: txClientId,
          transaction_type: prop?.transaction_type || "vente",
          amount_mad: Number(txAmount),
          commission_mad: Number(txCommission || 0),
          notes: "Transaction initiée depuis l'espace Conseiller",
        }),
      });
      setFeedback({ type: "ok", text: "Transaction enregistrée : le bien est désormais réservé et masqué de la recherche." });
      loadData();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Erreur transaction" });
    }
  };

  const updateTxStatus = async (id: string, status: string) => {
    try {
      await apiFetch(`/api/transactions/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setFeedback({
        type: "ok",
        text:
          status === "finalisee"
            ? "Vente/Location finalisée : le bien est retiré des annonces actives."
            : "Transaction annulée : le bien redevient disponible.",
      });
      loadData();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Erreur" });
    }
  };

  const changeVisitStatus = async (visitId: string, status: string) => {
    try {
      await apiFetch(`/api/visits/${visitId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setFeedback({ type: "ok", text: `Statut de la visite mis à jour (${status}).` });
      loadData();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Erreur visite" });
    }
  };

  const handleCreateAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch("/api/reference/agencies", {
        method: "POST",
        body: JSON.stringify({
          name: agencyName,
          city: agencyCity,
          address: agencyAddress,
          phone: agencyPhone,
          email: agencyEmail,
        }),
      });
      setFeedback({ type: "ok", text: `Agence « ${agencyName} » créée.` });
      setAgencyName("");
      setAgencyAddress("");
      setAgencyEmail("");
      loadData();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Erreur agence" });
    }
  };

  const handleDeleteAgency = async (id: string) => {
    try {
      await apiFetch(`/api/reference/agencies/${id}`, { method: "DELETE" });
      setFeedback({ type: "ok", text: "Agence supprimée." });
      loadData();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Erreur suppression agence" });
    }
  };

  const handleCreateAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch("/api/reference/agents", {
        method: "POST",
        body: JSON.stringify({
          full_name: agentName,
          email: agentEmail,
          password: agentPassword,
          phone: agentPhone,
          agency_id: agentAgencyId,
          license_number: agentLicense,
          specialty: agentSpecialty,
        }),
      });
      setFeedback({ type: "ok", text: `Agent « ${agentName} » créé avec accès Espace Pro.` });
      setAgentName("");
      setAgentEmail("");
      setAgentLicense("LIC-MA-");
      loadData();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Erreur agent" });
    }
  };

  const handleDeleteAgent = async (id: string) => {
    try {
      await apiFetch(`/api/reference/agents/${id}`, { method: "DELETE" });
      setFeedback({ type: "ok", text: "Agent supprimé." });
      loadData();
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Erreur suppression agent" });
    }
  };

  const tabButton = (key: typeof tab, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => setTab(key)}
      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
        tab === key
          ? "bg-navy-900 text-gold-300 shadow"
          : "text-slate-600 dark:text-slate-300 hover:bg-ivory-200/70 dark:hover:bg-navy-900"
      }`}
    >
      {icon} {label}
    </button>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-600 dark:text-gold-400">
            Gestion &amp; Portefeuille
          </span>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-navy-900 dark:text-white">
            Espace Professionnel ({user?.role === "admin" ? "Administrateur" : "Conseiller"})
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Gérez vos biens avec photos, propriétaires, visites, ventes et locations en temps réel.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-2xl border border-ivory-300 dark:border-gold-500/20 p-1.5 bg-ivory-50 dark:bg-navy-800 shadow-sm">
          {tabButton("properties", `Biens (${properties.length})`, <Building2 className="w-4 h-4" />)}
          {tabButton("owners", `Propriétaires (${owners.length})`, <Users className="w-4 h-4" />)}
          {tabButton("visits", `Visites (${visits.length})`, <CalendarCheck className="w-4 h-4" />)}
          {tabButton("transactions", `Ventes & Locations (${transactions.length})`, <FileCheck2 className="w-4 h-4" />)}
          {user?.role === "admin" && tabButton("admin", "Agences & Agents", <Shield className="w-4 h-4" />)}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-4 rounded-2xl border text-sm flex items-center justify-between ${
            feedback.type === "ok"
              ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-300"
              : "bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300"
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: PROPERTIES (Create, Edit, Publish/Archive, Photos, Delete) */}
      {tab === "properties" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveProperty}
            className="lg:col-span-5 p-5 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 shadow-sm space-y-3 text-sm"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg flex items-center gap-2 text-navy-900 dark:text-white">
                <PlusCircle className="w-5 h-5 text-gold-500" />{" "}
                {editingPropertyId ? "Modifier le bien" : "Publier une annonce"}
              </h2>
              {editingPropertyId && (
                <button
                  type="button"
                  onClick={resetPropertyForm}
                  className="text-xs text-slate-500 hover:text-gold-600 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Nouveau
                </button>
              )}
            </div>

            <input
              type="text"
              required
              minLength={5}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Titre (ex: Villa piscine Anfa)"
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
            />
            <textarea
              required
              minLength={10}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description détaillée du bien..."
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={txType}
                onChange={(e) => setTxType(e.target.value as "vente" | "location")}
                className="px-2.5 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              >
                <option value="vente">Vente</option>
                <option value="location">Location</option>
              </select>
              <select
                value={propType}
                onChange={(e) => setPropType(e.target.value)}
                className="px-2.5 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              >
                {["appartement", "villa", "riad", "duplex", "studio", "bureau", "terrain"].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={propStatus}
                onChange={(e) => setPropStatus(e.target.value)}
                className="px-2.5 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              >
                <option value="disponible">Publiée</option>
                <option value="archive">Archivée</option>
                <option value="reserve">Réservée</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                value={priceMad}
                onChange={(e) => setPriceMad(e.target.value)}
                placeholder="Prix MAD"
                className="px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              />
              <input
                type="number"
                required
                value={surfaceM2}
                onChange={(e) => setSurfaceM2(e.target.value)}
                placeholder="Surface m²"
                className="px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={rooms}
                onChange={(e) => setRooms(e.target.value)}
                placeholder="Pièces"
                className="px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              />
              <input
                type="number"
                value={bedrooms}
                onChange={(e) => setBedrooms(e.target.value)}
                placeholder="Chambres"
                className="px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              />
              <input
                type="number"
                value={bathrooms}
                onChange={(e) => setBathrooms(e.target.value)}
                placeholder="SDB"
                className="px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              />
            </div>
            <select
              value={neighborhoodId}
              onChange={(e) => setNeighborhoodId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
            >
              {neighborhoods.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.city} — {n.name}
                </option>
              ))}
            </select>
            <select
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
            >
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  Propriétaire : {o.full_name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Adresse"
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
            />
            <div className="flex flex-wrap gap-3 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={hasPool} onChange={(e) => setHasPool(e.target.checked)} className="accent-gold-500" /> Piscine
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={hasParking} onChange={(e) => setHasParking(e.target.checked)} className="accent-gold-500" /> Parking
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={hasGarden} onChange={(e) => setHasGarden(e.target.checked)} className="accent-gold-500" /> Jardin
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={hasElevator} onChange={(e) => setHasElevator(e.target.checked)} className="accent-gold-500" /> Ascenseur
              </label>
            </div>

            {/* Photos Gallery Selector */}
            <div className="pt-2 border-t border-ivory-300 dark:border-slate-700 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-navy-900 dark:text-white">
                <span className="inline-flex items-center gap-1.5">
                  <ImagePlus className="w-4 h-4 text-gold-500" /> Photos du bien ({photos.length})
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {PRESET_PHOTOS.map((url) => {
                  const selected = photos.includes(url);
                  return (
                    <button
                      key={url}
                      type="button"
                      onClick={() => togglePresetPhoto(url)}
                      className={`h-12 rounded-lg overflow-hidden border-2 transition cursor-pointer ${
                        selected ? "border-gold-500 ring-1 ring-gold-400" : "border-transparent opacity-60 hover:opacity-100"
                      }`}
                    >
                      <img src={assetUrl(url)} alt="Aperçu bien" className="w-full h-full object-cover" />
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={customPhotoUrl}
                  onChange={(e) => setCustomPhotoUrl(e.target.value)}
                  placeholder="Ajouter URL photo..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 text-xs"
                />
                <button
                  type="button"
                  onClick={addCustomPhoto}
                  className="px-3 py-1.5 rounded-lg bg-navy-900 text-gold-300 text-xs font-semibold cursor-pointer"
                >
                  Ajouter
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-gold-300 to-gold-500 hover:from-gold-200 hover:to-gold-400 text-navy-950 font-bold shadow cursor-pointer"
            >
              {editingPropertyId ? "Enregistrer les modifications" : "Publier l'annonce"}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-2.5">
            {properties.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 flex flex-wrap items-center justify-between gap-3 shadow-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={assetUrl(p.images?.[0] || PRESET_PHOTOS[0])}
                    alt={p.title}
                    className="w-14 h-14 rounded-xl object-cover shrink-0 border border-ivory-300"
                  />
                  <div className="min-w-0">
                    <Link
                      to={`/biens/${p.id}`}
                      className="font-display font-bold text-navy-900 dark:text-white hover:text-gold-600 truncate block"
                    >
                      {p.title}
                    </Link>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {p.reference_code} · {p.neighborhood}, {p.city} · {formatMad(p.price_mad, p.transaction_type)} ·{" "}
                      <span
                        className={`font-semibold capitalize ${
                          p.status === "disponible"
                            ? "text-emerald-600"
                            : p.status === "archive"
                              ? "text-slate-400"
                              : "text-amber-600"
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => startEditProperty(p)}
                    className="p-2 rounded-lg bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 text-slate-600 hover:text-gold-600 cursor-pointer"
                    title="Modifier"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleArchiveProperty(p)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-gold-500 cursor-pointer"
                    title={p.status === "archive" ? "Republier" : "Archiver"}
                  >
                    <Archive className="w-3.5 h-3.5 text-gold-500" />
                    {p.status === "archive" ? "Publier" : "Archiver"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProperty(p.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    title="Supprimer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: OWNERS MANAGEMENT */}
      {tab === "owners" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveOwner}
            className="lg:col-span-5 p-5 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 shadow-sm space-y-3 text-sm"
          >
            <h2 className="font-display font-bold text-lg text-navy-900 dark:text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-gold-500" />{" "}
              {editingOwnerId ? "Modifier le propriétaire" : "Nouveau propriétaire"}
            </h2>
            <input
              type="text"
              required
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="Nom complet ou société"
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
            />
            <input
              type="email"
              required
              value={ownerEmail}
              onChange={(e) => setOwnerEmail(e.target.value)}
              placeholder="E-mail"
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
            />
            <input
              type="text"
              required
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(e.target.value)}
              placeholder="Téléphone"
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={ownerType}
                onChange={(e) => setOwnerType(e.target.value as "particulier" | "promoteur" | "entreprise")}
                className="px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              >
                <option value="particulier">Particulier</option>
                <option value="promoteur">Promoteur</option>
                <option value="entreprise">Entreprise</option>
              </select>
              <input
                type="text"
                required
                value={ownerCity}
                onChange={(e) => setOwnerCity(e.target.value)}
                placeholder="Ville"
                className="px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 font-bold cursor-pointer"
            >
              {editingOwnerId ? "Mettre à jour" : "Ajouter le propriétaire"}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-2.5">
            {owners.map((o) => (
              <div
                key={o.id}
                className="p-4 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 flex items-center justify-between gap-4"
              >
                <div>
                  <div className="font-bold text-sm text-navy-900 dark:text-white">{o.full_name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {o.owner_type} · {o.city} · {o.email} · {o.phone}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingOwnerId(o.id);
                      setOwnerName(o.full_name);
                      setOwnerEmail(o.email);
                      setOwnerPhone(o.phone);
                      setOwnerType(o.owner_type);
                      setOwnerCity(o.city);
                    }}
                    className="p-2 rounded-lg bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 hover:text-gold-600 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteOwner(o.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: VISITS CONFIRMATION */}
      {tab === "visits" && (
        <div className="space-y-3">
          {visits.map((v) => (
            <div
              key={v.id}
              className="p-4 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <Link to={`/biens/${v.property_id}`} className="font-bold text-navy-900 dark:text-white hover:text-gold-600">
                  {v.property_title}
                </Link>
                <div className="text-xs text-slate-500 mt-0.5">
                  {v.property_neighborhood}, {v.property_city} · Client : {v.client_name} · Agent : {v.agent_name}
                </div>
                <div className="text-xs font-mono text-gold-600 dark:text-gold-400 mt-1">
                  {new Date(v.scheduled_start).toLocaleString("fr-FR")} →{" "}
                  {new Date(v.scheduled_end).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-semibold capitalize bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700">
                  {v.status}
                </span>
                {v.status === "planifiee" && (
                  <button
                    type="button"
                    onClick={() => changeVisitStatus(v.id, "confirmee")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    <CheckCircle className="w-3.5 h-3.5" /> Confirmer
                  </button>
                )}
                {v.status === "confirmee" && (
                  <button
                    type="button"
                    onClick={() => changeVisitStatus(v.id, "terminee")}
                    className="px-3 py-1.5 rounded-lg bg-navy-900 text-gold-300 text-xs font-semibold cursor-pointer"
                  >
                    Terminer
                  </button>
                )}
                {(v.status === "planifiee" || v.status === "confirmee") && (
                  <button
                    type="button"
                    onClick={() => changeVisitStatus(v.id, "annulee")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-600 text-xs font-semibold cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Annuler
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: SALES & RENTALS TRANSACTIONS */}
      {tab === "transactions" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateTransaction}
            className="lg:col-span-5 p-5 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 space-y-3 text-sm"
          >
            <h2 className="font-display font-bold text-lg flex items-center gap-2 text-navy-900 dark:text-white">
              <FileCheck2 className="w-5 h-5 text-gold-500" /> Enregistrer vente / location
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
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
            >
              {properties
                .filter((p) => p.status === "disponible")
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.reference_code} — {p.title}
                  </option>
                ))}
            </select>
            <select
              value={txClientId}
              onChange={(e) => setTxClientId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} ({c.email})
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              value={txAmount}
              onChange={(e) => setTxAmount(e.target.value)}
              placeholder="Montant MAD"
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
            />
            <input
              type="number"
              required
              value={txCommission}
              onChange={(e) => setTxCommission(e.target.value)}
              placeholder="Commission MAD"
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 font-bold cursor-pointer">
              Initier la transaction
            </button>
          </form>

          <div className="lg:col-span-7 space-y-2.5">
            {transactions.map((t) => (
              <div
                key={t.id}
                className="p-4 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="font-bold text-sm text-navy-900 dark:text-white">{t.property_title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Client : {t.client_name} · {formatMad(t.amount_mad, t.transaction_type)} · Statut bien :{" "}
                    <span className="font-semibold">{t.property_status}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 capitalize">
                    {t.status}
                  </span>
                  {t.status === "en_cours" && (
                    <>
                      <button
                        type="button"
                        onClick={() => updateTxStatus(t.id, "finalisee")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Finaliser
                      </button>
                      <button
                        type="button"
                        onClick={() => updateTxStatus(t.id, "annulee")}
                        className="px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-600 text-xs font-semibold cursor-pointer"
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
      )}

      {/* TAB 5: ADMIN AGENCIES & AGENTS */}
      {tab === "admin" && user?.role === "admin" && (
        <div className="space-y-8">
          {/* Agencies CRUD */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleCreateAgency}
              className="lg:col-span-5 p-5 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 space-y-3 text-sm"
            >
              <h2 className="font-display font-bold text-lg text-navy-900 dark:text-white flex items-center gap-2">
                <Building2 className="w-5 h-5 text-gold-500" /> Nouvelle agence
              </h2>
              <input
                type="text"
                required
                value={agencyName}
                onChange={(e) => setAgencyName(e.target.value)}
                placeholder="Nom de l'agence"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={agencyCity}
                  onChange={(e) => setAgencyCity(e.target.value)}
                  placeholder="Ville"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
                />
                <input
                  type="text"
                  required
                  value={agencyPhone}
                  onChange={(e) => setAgencyPhone(e.target.value)}
                  placeholder="Téléphone"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
                />
              </div>
              <input
                type="text"
                required
                value={agencyAddress}
                onChange={(e) => setAgencyAddress(e.target.value)}
                placeholder="Adresse"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              />
              <input
                type="email"
                required
                value={agencyEmail}
                onChange={(e) => setAgencyEmail(e.target.value)}
                placeholder="E-mail agence"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-navy-900 text-gold-300 font-bold cursor-pointer">
                Créer l&apos;agence
              </button>
            </form>

            <div className="lg:col-span-7 space-y-2.5">
              {agencies.map((a) => (
                <div
                  key={a.id}
                  className="p-4 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-bold text-sm text-navy-900 dark:text-white">{a.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {a.city} · {a.address} · {a.phone} · {a.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAgency(a.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Agents CRUD */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleCreateAgent}
              className="lg:col-span-5 p-5 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 space-y-3 text-sm"
            >
              <h2 className="font-display font-bold text-lg text-navy-900 dark:text-white flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-gold-500" /> Nouvel agent immobilier
              </h2>
              <input
                type="text"
                required
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                placeholder="Nom complet"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="email"
                  required
                  value={agentEmail}
                  onChange={(e) => setAgentEmail(e.target.value)}
                  placeholder="E-mail pro"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
                />
                <input
                  type="password"
                  required
                  value={agentPassword}
                  onChange={(e) => setAgentPassword(e.target.value)}
                  placeholder="Mot de passe"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
                />
              </div>
              <select
                value={agentAgencyId}
                onChange={(e) => setAgentAgencyId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              >
                {agencies.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.city})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={agentLicense}
                  onChange={(e) => setAgentLicense(e.target.value)}
                  placeholder="N° Licence (ex: LIC-MA-2099)"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
                />
                <input
                  type="text"
                  required
                  value={agentSpecialty}
                  onChange={(e) => setAgentSpecialty(e.target.value)}
                  placeholder="Spécialité"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
                />
              </div>
              <input
                type="text"
                value={agentPhone}
                onChange={(e) => setAgentPhone(e.target.value)}
                placeholder="Téléphone"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
              />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 font-bold cursor-pointer">
                Créer le compte agent
              </button>
            </form>

            <div className="lg:col-span-7 space-y-2.5">
              {agents.map((ag) => (
                <div
                  key={ag.id}
                  className="p-4 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-bold text-sm text-navy-900 dark:text-white">
                      {ag.full_name}{" "}
                      <span className="ml-1 font-mono text-xs text-gold-600 dark:text-gold-400">
                        {ag.license_number}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {ag.agency_name} ({ag.city}) · {ag.specialty} · {ag.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAgent(ag.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
