import { GeoPoint, NeighborhoodSpec, PropertyItem, SearchFilters, SearchResponse, User } from "./types";

const STORAGE_KEY = "atlasimmo_gh_demo_state_v1";

function resolveImg(path: string): string {
  if (!path || path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:")) return path;
  const base = import.meta.env.BASE_URL || "/";
  const cleanBase = base.endsWith("/") ? base : `${base}/`;
  return `${cleanBase}${path.startsWith("/") ? path.slice(1) : path}`;
}

function makePoly(lat: number, lon: number, dLat = 0.014, dLon = 0.016): GeoPoint[] {
  return [
    { lat: +(lat - dLat).toFixed(5), lon: +(lon - dLon).toFixed(5) },
    { lat: +(lat + dLat).toFixed(5), lon: +(lon - dLon).toFixed(5) },
    { lat: +(lat + dLat).toFixed(5), lon: +(lon + dLon).toFixed(5) },
    { lat: +(lat - dLat).toFixed(5), lon: +(lon + dLon).toFixed(5) },
  ];
}

const DEMO_NEIGHBORHOODS: NeighborhoodSpec[] = [
  { id: "nb-anfa", city: "Casablanca", name: "Anfa", center_lat: 33.591, center_lon: -7.658, polygon: makePoly(33.591, -7.658) },
  { id: "nb-maarif", city: "Casablanca", name: "Maârif", center_lat: 33.5815, center_lon: -7.6345, polygon: makePoly(33.5815, -7.6345) },
  { id: "nb-gauthier", city: "Casablanca", name: "Gauthier", center_lat: 33.5895, center_lon: -7.6285, polygon: makePoly(33.5895, -7.6285) },
  { id: "nb-aindiab", city: "Casablanca", name: "Aïn Diab", center_lat: 33.596, center_lon: -7.685, polygon: makePoly(33.596, -7.685) },
  { id: "nb-agdal", city: "Rabat", name: "Agdal", center_lat: 33.997, center_lon: -6.851, polygon: makePoly(33.997, -6.851) },
  { id: "nb-hayriad", city: "Rabat", name: "Hay Riad", center_lat: 33.956, center_lon: -6.872, polygon: makePoly(33.956, -6.872) },
  { id: "nb-souissi", city: "Rabat", name: "Souissi", center_lat: 33.972, center_lon: -6.834, polygon: makePoly(33.972, -6.834) },
  { id: "nb-gueliz", city: "Marrakech", name: "Guéliz", center_lat: 31.634, center_lon: -8.012, polygon: makePoly(31.634, -8.012) },
  { id: "nb-hivernage", city: "Marrakech", name: "Hivernage", center_lat: 31.622, center_lon: -8.008, polygon: makePoly(31.622, -8.008) },
  { id: "nb-palmeraie", city: "Marrakech", name: "Palmeraie", center_lat: 31.674, center_lon: -7.962, polygon: makePoly(31.674, -7.962) },
  { id: "nb-medina", city: "Marrakech", name: "Médina", center_lat: 31.6295, center_lon: -7.989, polygon: makePoly(31.6295, -7.989) },
  { id: "nb-malabata", city: "Tanger", name: "Malabata", center_lat: 35.774, center_lon: -5.772, polygon: makePoly(35.774, -5.772) },
  { id: "nb-iberia", city: "Tanger", name: "Iberia", center_lat: 35.782, center_lon: -5.818, polygon: makePoly(35.782, -5.818) },
  { id: "nb-founty", city: "Agadir", name: "Founty", center_lat: 30.402, center_lon: -9.596, polygon: makePoly(30.402, -9.596) },
  { id: "nb-vn-fes", city: "Fès", name: "Ville Nouvelle", center_lat: 34.036, center_lon: -5.004, polygon: makePoly(34.036, -5.004) },
  { id: "nb-hamria", city: "Meknès", name: "Hamria", center_lat: 33.8935, center_lon: -5.547, polygon: makePoly(33.8935, -5.547) },
  { id: "nb-martil", city: "Tétouan", name: "Martil", center_lat: 35.6165, center_lon: -5.2755, polygon: makePoly(35.6165, -5.2755) },
];

const DEMO_USERS: Record<string, User> = {
  "client@atlasimmo.ma": {
    id: "u-client-1",
    email: "client@atlasimmo.ma",
    full_name: "Salma El Amrani",
    phone: "+212 661 11 22 33",
    role: "client",
  },
  "agent.casa@atlasimmo.ma": {
    id: "u-agent-casa",
    email: "agent.casa@atlasimmo.ma",
    full_name: "Amine Mansouri",
    phone: "+212 660 40 55 10",
    role: "agent",
    agent_id: "ag-casa",
    agency_id: "agency-casa",
  },
  "agent.rabat@atlasimmo.ma": {
    id: "u-agent-rabat",
    email: "agent.rabat@atlasimmo.ma",
    full_name: "Nadia Benali",
    phone: "+212 660 41 55 11",
    role: "agent",
    agent_id: "ag-rabat",
    agency_id: "agency-rabat",
  },
  "admin@atlasimmo.ma": {
    id: "u-admin-1",
    email: "admin@atlasimmo.ma",
    full_name: "Karim Benjelloun (Admin)",
    phone: "+212 661 00 00 01",
    role: "admin",
  },
};

const INITIAL_AGENCIES = [
  { id: "agency-casa", name: "AtlasImmo Casablanca Prestige", city: "Casablanca", address: "142 Boulevard d'Anfa, Casablanca", phone: "+212 522 39 10 00", email: "casa@atlasimmo.ma" },
  { id: "agency-rabat", name: "AtlasImmo Rabat Capitale", city: "Rabat", address: "45 Avenue Fal Ould Oumeir, Agdal, Rabat", phone: "+212 537 68 22 00", email: "rabat@atlasimmo.ma" },
  { id: "agency-marrakech", name: "AtlasImmo Marrakech Riads", city: "Marrakech", address: "18 Avenue Mohammed VI, Guéliz", phone: "+212 524 44 15 00", email: "marrakech@atlasimmo.ma" },
  { id: "agency-tanger", name: "AtlasImmo Tanger Détroit", city: "Tanger", address: "29 Boulevard Pasteur, Tanger", phone: "+212 539 94 31 00", email: "tanger@atlasimmo.ma" },
  { id: "agency-agadir", name: "AtlasImmo Agadir Baie", city: "Agadir", address: "10 Boulevard du 20 Août, Founty", phone: "+212 528 84 19 00", email: "agadir@atlasimmo.ma" },
  { id: "agency-fes", name: "AtlasImmo Fès Patrimoine", city: "Fès", address: "8 Avenue Hassan II, Ville Nouvelle", phone: "+212 535 62 45 00", email: "fes@atlasimmo.ma" },
];

const INITIAL_OWNERS = [
  { id: "ow-1", full_name: "Abdellah Fassi", email: "abdellah.fassi@atlasimmo.ma", phone: "+212 663 61 44 12", owner_type: "particulier", city: "Casablanca" },
  { id: "ow-2", full_name: "SCI Maghreb Immo #46", email: "contact@maghrebimmo.ma", phone: "+212 522 44 88 00", owner_type: "entreprise", city: "Marrakech" },
  { id: "ow-3", full_name: "Amina Bennani", email: "amina.bennani@atlasimmo.ma", phone: "+212 663 54 44 12", owner_type: "particulier", city: "Rabat" },
  { id: "ow-4", full_name: "Atlas Résidences Promotion", email: "promo@atlasresidences.ma", phone: "+212 522 77 33 10", owner_type: "promoteur", city: "Tanger" },
];

const INITIAL_AGENTS = [
  { id: "ag-casa", user_id: "u-agent-casa", full_name: "Amine Mansouri", email: "agent.casa@atlasimmo.ma", phone: "+212 660 40 55 10", is_active: true, license_number: "LIC-MA-1001", specialty: "Villas & Prestige", agency_id: "agency-casa", agency_name: "AtlasImmo Casablanca Prestige", city: "Casablanca" },
  { id: "ag-rabat", user_id: "u-agent-rabat", full_name: "Nadia Benali", email: "agent.rabat@atlasimmo.ma", phone: "+212 660 41 55 11", is_active: true, license_number: "LIC-MA-1002", specialty: "Résidentiel & Ambassades", agency_id: "agency-rabat", agency_name: "AtlasImmo Rabat Capitale", city: "Rabat" },
  { id: "ag-marrakech", user_id: "u-agent-marrakech", full_name: "Laila Naciri", email: "agent.marrakech@atlasimmo.ma", phone: "+212 660 42 55 12", is_active: true, license_number: "LIC-MA-1003", specialty: "Riads & Palmeraie", agency_id: "agency-marrakech", agency_name: "AtlasImmo Marrakech Riads", city: "Marrakech" },
  { id: "ag-tanger", user_id: "u-agent-tanger", full_name: "Hamza El Fassi", email: "agent.tanger@atlasimmo.ma", phone: "+212 660 43 55 13", is_active: true, license_number: "LIC-MA-1004", specialty: "Vue Mer & Malabata", agency_id: "agency-tanger", agency_name: "AtlasImmo Tanger Détroit", city: "Tanger" },
];

function mkProp(
  idx: number,
  cfg: {
    title: string;
    tx: "vente" | "location";
    type: string;
    price: number;
    surface: number;
    rooms: number;
    bedrooms: number;
    bathrooms: number;
    nbId: string;
    address: string;
    imgs: string[];
    pool?: boolean;
    garden?: boolean;
    parking?: boolean;
    elevator?: boolean;
  }
): PropertyItem {
  const nb = DEMO_NEIGHBORHOODS.find((n) => n.id === cfg.nbId) || DEMO_NEIGHBORHOODS[0];
  const lat = +(nb.center_lat + (((idx * 17) % 11) - 5) * 0.0012).toFixed(5);
  const lon = +(nb.center_lon + (((idx * 23) % 11) - 5) * 0.0014).toFixed(5);
  const ag = INITIAL_AGENTS[idx % INITIAL_AGENTS.length];
  const agency = INITIAL_AGENCIES.find((a) => a.id === ag.agency_id) || INITIAL_AGENCIES[0];
  const owner = INITIAL_OWNERS[idx % INITIAL_OWNERS.length];
  return {
    id: `demo-prop-${String(idx).padStart(3, "0")}`,
    reference_code: `MA-${nb.city.slice(0, 3).toUpperCase()}-${String(1000 + idx)}`,
    title: cfg.title,
    description: `Magnifique ${cfg.type} de ${cfg.surface} m² situé au cœur du quartier ${nb.name} à ${nb.city} (${cfg.address}). Finitions nobles, orientation lumineuse et prestations haut de gamme.`,
    transaction_type: cfg.tx,
    property_type: cfg.type,
    status: "disponible",
    price_mad: cfg.price,
    surface_m2: cfg.surface,
    price_per_m2: Math.round(cfg.price / cfg.surface),
    rooms: cfg.rooms,
    bedrooms: cfg.bedrooms,
    bathrooms: cfg.bathrooms,
    floor: cfg.type === "villa" || cfg.type === "riad" ? null : (idx % 6) + 1,
    has_elevator: cfg.elevator ?? (cfg.type === "appartement" || cfg.type === "duplex"),
    has_parking: cfg.parking ?? true,
    has_garden: cfg.garden ?? (cfg.type === "villa" || cfg.type === "riad"),
    has_pool: cfg.pool ?? (cfg.type === "villa" || cfg.type === "riad"),
    city: nb.city,
    neighborhood_id: nb.id,
    neighborhood: nb.name,
    address: `${cfg.address}, ${nb.name}, ${nb.city}`,
    latitude: lat,
    longitude: lon,
    location: { lat, lon },
    images: cfg.imgs,
    agency_name: agency.name,
    agent_name: ag.full_name,
    agency: { id: agency.id, name: agency.name, city: agency.city, phone: agency.phone, email: agency.email },
    agent: { id: ag.id, full_name: ag.full_name, email: ag.email, phone: ag.phone, license_number: ag.license_number },
    owner: { id: owner.id, full_name: owner.full_name, owner_type: owner.owner_type },
    published_at: new Date(Date.now() - idx * 86400000).toISOString(),
  };
}

const INITIAL_PROPERTIES: PropertyItem[] = [
  mkProp(1, { title: "Villa Contemporaine & Piscine Miroir à Anfa", tx: "vente", type: "villa", price: 14500000, surface: 520, rooms: 8, bedrooms: 5, bathrooms: 5, nbId: "nb-anfa", address: "14 Boulevard d'Anfa", imgs: ["/images/hero-villa-anfa.jpg", "/images/gal-terrasse-piscine.jpg", "/images/gal-salon-luxe.jpg"], pool: true, garden: true }),
  mkProp(2, { title: "Appartement d'exception à louer à Gauthier, Casablanca", tx: "location", type: "appartement", price: 18500, surface: 155, rooms: 4, bedrooms: 3, bathrooms: 2, nbId: "nb-gauthier", address: "28 Rue Jean Jaurès", imgs: ["/images/gal-salon-luxe.jpg", "/images/gal-cuisine-design.jpg", "/images/col-appart-meuble.jpg"], pool: false }),
  mkProp(3, { title: "Riad d'Exception & Patio Arboré à la Médina", tx: "vente", type: "riad", price: 9200000, surface: 380, rooms: 7, bedrooms: 5, bathrooms: 5, nbId: "nb-medina", address: "Derb El Cadi", imgs: ["/images/hero-riad-marrakech.jpg", "/images/col-riad-patio.jpg", "/images/gal-chambre-riad.jpg"], pool: true, garden: true }),
  mkProp(4, { title: "Duplex Panoramique à louer à Anfa, Casablanca", tx: "location", type: "duplex", price: 26500, surface: 210, rooms: 5, bedrooms: 3, bathrooms: 3, nbId: "nb-anfa", address: "50 Boulevard d'Anfa", imgs: ["/images/col-duplex-design.jpg", "/images/gal-loft-lumineux.jpg", "/images/gal-suite-parentale.jpg"], pool: false }),
  mkProp(5, { title: "Villa Prestige avec Piscine à Souissi, Rabat", tx: "vente", type: "villa", price: 11200000, surface: 460, rooms: 7, bedrooms: 4, bathrooms: 4, nbId: "nb-souissi", address: "19 Avenue Imam Malik", imgs: ["/images/col-villa-piscine.jpg", "/images/gal-villa-facade.jpg", "/images/hero-salon-rabat.jpg"], pool: true, garden: true }),
  mkProp(6, { title: "Appartement lumineux à vendre à Maârif, Casablanca", tx: "vente", type: "appartement", price: 2450000, surface: 118, rooms: 4, bedrooms: 3, bathrooms: 2, nbId: "nb-maarif", address: "84 Boulevard Zerktouni", imgs: ["/images/col-appart-meuble.jpg", "/images/hero-salon-rabat.jpg", "/images/gal-cuisine-design.jpg"], pool: false }),
  mkProp(7, { title: "Villa Soleil & Terrasse à Palmeraie, Marrakech", tx: "vente", type: "villa", price: 16340000, surface: 610, rooms: 9, bedrooms: 6, bathrooms: 6, nbId: "nb-palmeraie", address: "Circuit de la Palmeraie", imgs: ["/images/gal-terrasse-piscine.jpg", "/images/hero-villa-tanger.jpg", "/images/gal-suite-parentale.jpg"], pool: true, garden: true }),
  mkProp(8, { title: "Appartement Réception & Cuisine Îlot à Agdal, Rabat", tx: "vente", type: "appartement", price: 3450000, surface: 145, rooms: 4, bedrooms: 3, bathrooms: 2, nbId: "nb-agdal", address: "45 Avenue Fal Ould Oumeir", imgs: ["/images/gal-cuisine-design.jpg", "/images/gal-loft-lumineux.jpg", "/images/gal-suite-parentale.jpg"], pool: false }),
  mkProp(9, { title: "Villa haut standing à louer à Iberia, Tanger", tx: "location", type: "location" === "location" ? "villa" : "villa", price: 48500, surface: 420, rooms: 7, bedrooms: 5, bathrooms: 4, nbId: "nb-iberia", address: "149 Boulevard de Paris", imgs: ["/images/hero-villa-tanger.jpg", "/images/gal-villa-facade.jpg", "/images/col-villa-piscine.jpg"], pool: true, garden: true }),
  mkProp(10, { title: "Appartement prestige à vendre à Hivernage, Marrakech", tx: "vente", type: "appartement", price: 4185000, surface: 186, rooms: 5, bedrooms: 4, bathrooms: 2, nbId: "nb-hivernage", address: "27 Boulevard Mohammed VI", imgs: ["/images/hero-salon-rabat.jpg", "/images/gal-suite-parentale.jpg", "/images/gal-cuisine-design.jpg"], pool: false }),
  mkProp(11, { title: "Studio Design meublé à louer à Hay Riad, Rabat", tx: "location", type: "studio", price: 7800, surface: 48, rooms: 2, bedrooms: 1, bathrooms: 1, nbId: "nb-hayriad", address: "12 Avenue Annakhil", imgs: ["/images/gal-studio-cosy.jpg", "/images/col-appart-meuble.jpg", "/images/gal-cuisine-design.jpg"], pool: false }),
  mkProp(12, { title: "Villa Vue Mer & Jardin à Malabata, Tanger", tx: "vente", type: "villa", price: 8900000, surface: 390, rooms: 7, bedrooms: 4, bathrooms: 4, nbId: "nb-malabata", address: "Route de Malabata", imgs: ["/images/gal-villa-facade.jpg", "/images/hero-villa-tanger.jpg", "/images/gal-terrasse-piscine.jpg"], pool: true, garden: true }),
  mkProp(13, { title: "Appartement Bord de Mer à Founty, Agadir", tx: "vente", type: "appartement", price: 2850000, surface: 135, rooms: 4, bedrooms: 3, bathrooms: 2, nbId: "nb-founty", address: "Boulevard du 20 Août", imgs: ["/images/gal-loft-lumineux.jpg", "/images/gal-suite-parentale.jpg", "/images/col-appart-meuble.jpg"], pool: false }),
  mkProp(14, { title: "Riad Authentique rénové à Fès Ville Nouvelle", tx: "vente", type: "riad", price: 5400000, surface: 310, rooms: 6, bedrooms: 4, bathrooms: 4, nbId: "nb-vn-fes", address: "Avenue Hassan II", imgs: ["/images/col-riad-patio.jpg", "/images/gal-chambre-riad.jpg", "/images/hero-riad-marrakech.jpg"], pool: true, garden: true }),
  mkProp(15, { title: "Appartement familial à louer à Aïn Diab, Casablanca", tx: "location", type: "appartement", price: 19000, surface: 160, rooms: 4, bedrooms: 3, bathrooms: 2, nbId: "nb-aindiab", address: "Corniche Aïn Diab", imgs: ["/images/gal-suite-parentale.jpg", "/images/gal-salon-luxe.jpg", "/images/gal-cuisine-design.jpg"], pool: true }),
  mkProp(16, { title: "Appartement moderne à vendre à Martil, Tétouan", tx: "vente", type: "appartement", price: 1180000, surface: 95, rooms: 3, bedrooms: 2, bathrooms: 2, nbId: "nb-martil", address: "Avenue de la Plage", imgs: ["/images/gal-chambre-riad.jpg", "/images/gal-studio-cosy.jpg", "/images/col-appart-meuble.jpg"], pool: false }),
  mkProp(17, { title: "Duplex avec terrasse à louer à Guéliz, Marrakech", tx: "location", type: "duplex", price: 16500, surface: 175, rooms: 4, bedrooms: 3, bathrooms: 2, nbId: "nb-gueliz", address: "Rue de la Liberté", imgs: ["/images/gal-salon-luxe.jpg", "/images/col-duplex-design.jpg", "/images/gal-terrasse-piscine.jpg"], pool: false }),
  mkProp(18, { title: "Appartement calme à vendre à Hamria, Meknès", tx: "vente", type: "appartement", price: 980000, surface: 102, rooms: 3, bedrooms: 2, bathrooms: 1, nbId: "nb-hamria", address: "Boulevard des FAR", imgs: ["/images/gal-cuisine-design.jpg", "/images/col-appart-meuble.jpg", "/images/gal-studio-cosy.jpg"], pool: false }),
];

interface DemoState {
  properties: PropertyItem[];
  favorites: string[];
  savedSearches: Array<{ id: string; name: string; criteria: SearchFilters; is_active: boolean; email_alerts: boolean; created_at: string }>;
  alerts: Array<{
    id: string;
    saved_search_id: string;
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
  }>;
  visits: Array<{
    id: string;
    property_id: string;
    property_title: string;
    property_city: string;
    property_neighborhood: string;
    property_address: string;
    property_price_mad: number;
    property_transaction_type: string;
    property_image: string;
    agent_id: string;
    agent_name: string;
    agent_phone: string | null;
    agent_email: string | null;
    agency_name: string;
    client_id: string;
    client_name: string;
    client_email: string;
    scheduled_start: string;
    scheduled_end: string;
    status: string;
    notes: string | null;
    created_at: string;
  }>;
  transactions: Array<{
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
  }>;
  owners: typeof INITIAL_OWNERS;
  agencies: typeof INITIAL_AGENCIES;
  agents: typeof INITIAL_AGENTS;
}

function createInitialState(): DemoState {
  const tomorrow = new Date(Date.now() + 86400000);
  tomorrow.setUTCHours(10, 0, 0, 0);
  const tomorrowEnd = new Date(tomorrow.getTime() + 3600000);
  const p9 = INITIAL_PROPERTIES[8];
  const p4 = INITIAL_PROPERTIES[3];

  return {
    properties: INITIAL_PROPERTIES,
    favorites: [INITIAL_PROPERTIES[8].id, INITIAL_PROPERTIES[3].id, INITIAL_PROPERTIES[6].id],
    savedSearches: [
      {
        id: "ss-demo-1",
        name: "Appartement à vendre à Anfa / Maârif (< 3M MAD)",
        criteria: { city: "Casablanca", transaction_type: "vente", property_type: "appartement", max_price: 3000000 },
        is_active: true,
        email_alerts: true,
        created_at: new Date().toISOString(),
      },
      {
        id: "ss-demo-2",
        name: "Villa avec piscine à Marrakech",
        criteria: { city: "Marrakech", property_type: "villa", has_pool: true },
        is_active: true,
        email_alerts: true,
        created_at: new Date().toISOString(),
      },
    ],
    alerts: [],
    visits: [
      {
        id: "visit-demo-1",
        property_id: p9.id,
        property_title: p9.title,
        property_city: p9.city,
        property_neighborhood: p9.neighborhood,
        property_address: p9.address,
        property_price_mad: p9.price_mad,
        property_transaction_type: p9.transaction_type,
        property_image: p9.images[0],
        agent_id: p9.agent?.id || "ag-tanger",
        agent_name: p9.agent?.full_name || "Hamza El Fassi",
        agent_phone: p9.agent?.phone || "+212 660 43 55 13",
        agent_email: p9.agent?.email || "agent.tanger@atlasimmo.ma",
        agency_name: p9.agency?.name || "AtlasImmo Tanger Détroit",
        client_id: "u-client-1",
        client_name: "Salma El Amrani",
        client_email: "client@atlasimmo.ma",
        scheduled_start: tomorrow.toISOString(),
        scheduled_end: tomorrowEnd.toISOString(),
        status: "confirmee",
        notes: "Visite confirmée par votre conseiller.",
        created_at: new Date().toISOString(),
      },
      {
        id: "visit-demo-2",
        property_id: p4.id,
        property_title: p4.title,
        property_city: p4.city,
        property_neighborhood: p4.neighborhood,
        property_address: p4.address,
        property_price_mad: p4.price_mad,
        property_transaction_type: p4.transaction_type,
        property_image: p4.images[0],
        agent_id: p4.agent?.id || "ag-casa",
        agent_name: p4.agent?.full_name || "Amine Mansouri",
        agent_phone: p4.agent?.phone || "+212 660 40 55 10",
        agent_email: p4.agent?.email || "agent.casa@atlasimmo.ma",
        agency_name: p4.agency?.name || "AtlasImmo Casablanca Prestige",
        client_id: "u-client-1",
        client_name: "Salma El Amrani",
        client_email: "client@atlasimmo.ma",
        scheduled_start: new Date(tomorrow.getTime() + 86400000).toISOString(),
        scheduled_end: new Date(tomorrowEnd.getTime() + 86400000).toISOString(),
        status: "planifiee",
        notes: "Demande envoyée via le portail.",
        created_at: new Date().toISOString(),
      },
    ],
    transactions: [],
    owners: INITIAL_OWNERS,
    agencies: INITIAL_AGENCIES,
    agents: INITIAL_AGENTS,
  };
}

function loadState(): DemoState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as DemoState;
  } catch {
    // ignore corrupted cache
  }
  const init = createInitialState();
  saveState(init);
  return init;
}

function saveState(state: DemoState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getDemoUser(): User | null {
  const token = localStorage.getItem("atlasimmo_token");
  if (!token) return null;
  if (token.startsWith("demo:")) {
    const email = token.slice(5);
    return DEMO_USERS[email] || { id: "u-custom", email, full_name: email.split("@")[0], role: "client" };
  }
  return null;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function pointInPolygon(pt: GeoPoint, poly: GeoPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].lon;
    const yi = poly[i].lat;
    const xj = poly[j].lon;
    const yj = poly[j].lat;
    const intersect = yi > pt.lat !== yj > pt.lat && pt.lon < ((xj - xi) * (pt.lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function matchesSearch(prop: PropertyItem, f: SearchFilters): boolean {
  if (prop.status !== "disponible") return false;
  if (f.city && prop.city.toLowerCase() !== f.city.toLowerCase()) return false;
  if (f.neighborhood && prop.neighborhood.toLowerCase() !== f.neighborhood.toLowerCase()) return false;
  if (f.transaction_type && prop.transaction_type !== f.transaction_type) return false;
  if (f.property_type && prop.property_type !== f.property_type) return false;
  if (f.min_price !== undefined && prop.price_mad < f.min_price) return false;
  if (f.max_price !== undefined && prop.price_mad > f.max_price) return false;
  if (f.min_surface !== undefined && prop.surface_m2 < f.min_surface) return false;
  if (f.max_surface !== undefined && prop.surface_m2 > f.max_surface) return false;
  if (f.min_rooms !== undefined && prop.rooms < f.min_rooms) return false;
  if (f.has_pool && !prop.has_pool) return false;
  if (f.has_garden && !prop.has_garden) return false;
  if (f.has_parking && !prop.has_parking) return false;
  if (f.has_elevator && !prop.has_elevator) return false;
  if (f.center_lat !== undefined && f.center_lon !== undefined && f.radius_km !== undefined) {
    if (haversineKm(f.center_lat, f.center_lon, prop.location.lat, prop.location.lon) > f.radius_km) return false;
  }
  if (f.polygon && f.polygon.length >= 3) {
    if (!pointInPolygon(prop.location, f.polygon)) return false;
  }
  if (f.q && f.q.trim()) {
    const tokens = f.q.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").split(/\s+/).filter(Boolean);
    const hay = `${prop.title} ${prop.description} ${prop.city} ${prop.neighborhood} ${prop.property_type}`
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "");
    for (const t of tokens) {
      if (!hay.includes(t.slice(0, Math.max(3, t.length - 1)))) return false;
    }
  }
  return true;
}

function hydrateProp(p: PropertyItem): PropertyItem {
  return { ...p, images: (p.images || []).map(resolveImg) };
}

function computeBuckets(items: PropertyItem[], keyFn: (p: PropertyItem) => string) {
  const map = new Map<string, number>();
  items.forEach((p) => {
    const k = keyFn(p);
    map.set(k, (map.get(k) || 0) + 1);
  });
  return Array.from(map.entries())
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count);
}

function buildAnalytics(props: PropertyItem[], cityFilter?: string | null) {
  const buildSection = (tx: "vente" | "location") => {
    const list = props.filter((p) => p.status === "disponible" && p.transaction_type === tx && (!cityFilter || p.city === cityFilter));
    const avgM2 = list.length ? list.reduce((s, p) => s + p.price_per_m2, 0) / list.length : 0;
    const avgMad = list.length ? list.reduce((s, p) => s + p.price_mad, 0) / list.length : 0;

    const byCity = new Map<string, PropertyItem[]>();
    const byNb = new Map<string, PropertyItem[]>();
    list.forEach((p) => {
      byCity.set(p.city, [...(byCity.get(p.city) || []), p]);
      byNb.set(`${p.city}::${p.neighborhood}`, [...(byNb.get(`${p.city}::${p.neighborhood}`) || []), p]);
    });

    const cities = Array.from(byCity.entries()).map(([city, arr]) => {
      const m2s = arr.map((x) => x.price_per_m2).sort((a, b) => a - b);
      return {
        city,
        count: arr.length,
        avg_price_m2: Math.round(arr.reduce((s, x) => s + x.price_per_m2, 0) / arr.length),
        median_price_m2: Math.round(m2s[Math.floor(m2s.length / 2)] || 0),
      };
    });

    const neighborhoods = Array.from(byNb.entries()).map(([k, arr]) => {
      const [city, neighborhood] = k.split("::");
      const m2s = arr.map((x) => x.price_per_m2);
      return {
        city,
        neighborhood,
        count: arr.length,
        avg_price_m2: Math.round(m2s.reduce((s, v) => s + v, 0) / arr.length),
        min_price_m2: Math.round(Math.min(...m2s)),
        max_price_m2: Math.round(Math.max(...m2s)),
        avg_surface: Math.round(arr.reduce((s, x) => s + x.surface_m2, 0) / arr.length),
      };
    });

    return {
      total: list.length,
      avg_price_m2: Math.round(avgM2),
      avg_price_mad: Math.round(avgMad),
      cities,
      neighborhoods,
    };
  };

  return {
    vente: buildSection("vente"),
    location: buildSection("location"),
  };
}

export async function demoFetch<T>(rawPath: string, options: RequestInit = {}): Promise<T> {
  const url = new URL(rawPath, "http://demo.local");
  const path = url.pathname;
  const method = (options.method || "GET").toUpperCase();
  const body = options.body && typeof options.body === "string" ? JSON.parse(options.body) : {};
  const state = loadState();
  const user = getDemoUser();

  // AUTH
  if (path === "/api/auth/login" && method === "POST") {
    const email = String(body.email || "").toLowerCase();
    const found = DEMO_USERS[email];
    if (!found) throw new Error("Identifiants incorrects en mode démo (utilisez l'accès rapide 1-clic)");
    return { access_token: `demo:${email}`, user: found } as T;
  }
  if (path === "/api/auth/register" && method === "POST") {
    const email = String(body.email || "").toLowerCase();
    const newUser: User = {
      id: `u-${Date.now()}`,
      email,
      full_name: String(body.full_name || "Nouveau Client"),
      phone: body.phone || null,
      role: "client",
    };
    DEMO_USERS[email] = newUser;
    return { access_token: `demo:${email}`, user: newUser } as T;
  }
  if (path === "/api/auth/me") {
    if (!user) throw new Error("Session expirée");
    return user as T;
  }

  // ANALYTICS
  if (path === "/api/analytics/overview") {
    return {
      counts: {
        agencies: state.agencies.length,
        agents: state.agents.length,
        owners: state.owners.length,
        properties: state.properties.length,
        available_properties: state.properties.filter((p) => p.status === "disponible").length,
        visits: state.visits.length,
        transactions: state.transactions.length,
        neighborhoods: DEMO_NEIGHBORHOODS.length,
      },
    } as T;
  }
  if (path === "/api/analytics/price-per-m2") {
    return buildAnalytics(state.properties, url.searchParams.get("city")) as T;
  }

  // REFERENCE
  if (path === "/api/reference/neighborhoods") {
    const cityFilter = url.searchParams.get("city");
    const items = cityFilter ? DEMO_NEIGHBORHOODS.filter((n) => n.city === cityFilter) : DEMO_NEIGHBORHOODS;
    return { items } as T;
  }
  if (path === "/api/reference/owners") {
    if (method === "GET") return state.owners as T;
    if (method === "POST") {
      const created = { id: `ow-${Date.now()}`, ...body };
      state.owners.unshift(created);
      saveState(state);
      return created as T;
    }
  }
  if (path.startsWith("/api/reference/owners/")) {
    const oid = path.split("/").pop()!;
    if (method === "PUT") {
      state.owners = state.owners.map((o) => (o.id === oid ? { ...o, ...body } : o));
      saveState(state);
      return state.owners.find((o) => o.id === oid) as T;
    }
    if (method === "DELETE") {
      state.owners = state.owners.filter((o) => o.id !== oid);
      saveState(state);
      return { deleted: oid } as T;
    }
  }
  if (path === "/api/reference/agencies") {
    if (method === "GET") return state.agencies as T;
    if (method === "POST") {
      const created = { id: `agency-${Date.now()}`, ...body };
      state.agencies.push(created);
      saveState(state);
      return created as T;
    }
  }
  if (path.startsWith("/api/reference/agencies/") && method === "DELETE") {
    const aid = path.split("/").pop()!;
    state.agencies = state.agencies.filter((a) => a.id !== aid);
    saveState(state);
    return { deleted: aid } as T;
  }
  if (path === "/api/reference/agents") {
    if (method === "GET") return state.agents as T;
    if (method === "POST") {
      const agency = state.agencies.find((a) => a.id === body.agency_id) || state.agencies[0];
      const created = {
        id: `ag-${Date.now()}`,
        user_id: `u-${Date.now()}`,
        full_name: body.full_name,
        email: body.email,
        phone: body.phone || null,
        is_active: true,
        license_number: body.license_number,
        specialty: body.specialty || "Résidentiel",
        agency_id: agency.id,
        agency_name: agency.name,
        city: agency.city,
      };
      state.agents.push(created);
      saveState(state);
      return created as T;
    }
  }
  if (path.startsWith("/api/reference/agents/") && method === "DELETE") {
    const agid = path.split("/").pop()!;
    state.agents = state.agents.filter((a) => a.id !== agid);
    saveState(state);
    return { deleted: agid } as T;
  }
  if (path === "/api/reference/clients") {
    return [{ id: "u-client-1", full_name: "Salma El Amrani", email: "client@atlasimmo.ma" }] as T;
  }

  // PROPERTIES SEARCH & CRUD
  if (path === "/api/properties/search" && method === "POST") {
    const f = body as SearchFilters;
    let matched = state.properties.filter((p) => matchesSearch(p, f)).map(hydrateProp);
    if (f.center_lat !== undefined && f.center_lon !== undefined) {
      matched = matched.map((p) => ({
        ...p,
        distance_km: +haversineKm(f.center_lat!, f.center_lon!, p.location.lat, p.location.lon).toFixed(2),
      }));
    }
    if (f.sort_by === "price_asc") matched.sort((a, b) => a.price_mad - b.price_mad);
    else if (f.sort_by === "price_desc") matched.sort((a, b) => b.price_mad - a.price_mad);
    else if (f.sort_by === "distance" && f.center_lat !== undefined) {
      matched.sort((a, b) => (a.distance_km || 0) - (b.distance_km || 0));
    }

    const page = f.page || 1;
    const pageSize = f.page_size || 20;
    const slice = matched.slice((page - 1) * pageSize, page * pageSize);

    const res: SearchResponse = {
      total: matched.length,
      page,
      page_size: pageSize,
      items: slice,
      facets: {
        cities: computeBuckets(matched, (p) => p.city),
        neighborhoods: computeBuckets(matched, (p) => p.neighborhood),
        transaction_types: computeBuckets(matched, (p) => p.transaction_type),
        property_types: computeBuckets(matched, (p) => p.property_type),
        rooms: [],
        price_ranges: [],
        avg_price_per_m2: {},
      },
      observability: { engine: "Aperçu Statique GitHub Pages", duration_ms: 4.2 },
    };
    return res as T;
  }
  if (path === "/api/properties/manage/mine") {
    return { items: state.properties.map(hydrateProp) } as T;
  }
  if (path === "/api/properties" && method === "POST") {
    const nb = DEMO_NEIGHBORHOODS.find((n) => n.id === body.neighborhood_id) || DEMO_NEIGHBORHOODS[0];
    const ag = state.agents[0];
    const agency = state.agencies[0];
    const owner = state.owners.find((o) => o.id === body.owner_id) || state.owners[0];
    const newProp: PropertyItem = {
      id: `demo-prop-${Date.now()}`,
      reference_code: `MA-${nb.city.slice(0, 3).toUpperCase()}-${Math.floor(Math.random() * 9000 + 1000)}`,
      title: body.title,
      description: body.description,
      transaction_type: body.transaction_type,
      property_type: body.property_type,
      status: body.status || "disponible",
      price_mad: Number(body.price_mad),
      surface_m2: Number(body.surface_m2),
      price_per_m2: Math.round(Number(body.price_mad) / Math.max(1, Number(body.surface_m2))),
      rooms: Number(body.rooms || 3),
      bedrooms: Number(body.bedrooms || 2),
      bathrooms: Number(body.bathrooms || 1),
      has_elevator: Boolean(body.has_elevator),
      has_parking: Boolean(body.has_parking),
      has_garden: Boolean(body.has_garden),
      has_pool: Boolean(body.has_pool),
      city: nb.city,
      neighborhood_id: nb.id,
      neighborhood: nb.name,
      address: body.address || `${nb.name}, ${nb.city}`,
      latitude: nb.center_lat,
      longitude: nb.center_lon,
      location: { lat: nb.center_lat, lon: nb.center_lon },
      images: body.images?.length ? body.images : ["/images/hero-villa-anfa.jpg"],
      agency_name: agency.name,
      agent_name: ag.full_name,
      agency: { id: agency.id, name: agency.name, city: agency.city, phone: agency.phone, email: agency.email },
      agent: { id: ag.id, full_name: ag.full_name, email: ag.email, phone: ag.phone, license_number: ag.license_number },
      owner: { id: owner.id, full_name: owner.full_name, owner_type: owner.owner_type },
      published_at: new Date().toISOString(),
    };
    state.properties.unshift(newProp);
    // Trigger demo Percolator alert for matching active saved searches
    state.savedSearches
      .filter((s) => s.is_active && matchesSearch(newProp, s.criteria))
      .forEach((s) => {
        state.alerts.unshift({
          id: `alert-${Date.now()}-${Math.random()}`,
          saved_search_id: s.id,
          saved_search_name: s.name,
          property_id: newProp.id,
          property_title: newProp.title,
          property_city: newProp.city,
          property_neighborhood: newProp.neighborhood,
          price_mad: newProp.price_mad,
          transaction_type: newProp.transaction_type,
          is_read: false,
          email_sent_at: s.email_alerts ? new Date().toISOString() : null,
          created_at: new Date().toISOString(),
        });
      });
    saveState(state);
    return hydrateProp(newProp) as T;
  }
  if (path.startsWith("/api/properties/")) {
    const pid = path.split("/").pop()!;
    if (method === "GET") {
      const prop = state.properties.find((p) => p.id === pid);
      if (!prop) throw new Error("Bien introuvable");
      return hydrateProp(prop) as T;
    }
    if (method === "PUT") {
      state.properties = state.properties.map((p) =>
        p.id === pid
          ? {
              ...p,
              ...body,
              price_per_m2:
                body.price_mad && body.surface_m2
                  ? Math.round(body.price_mad / body.surface_m2)
                  : p.price_per_m2,
            }
          : p
      );
      saveState(state);
      const updated = state.properties.find((p) => p.id === pid);
      return (updated ? hydrateProp(updated) : {}) as T;
    }
    if (method === "DELETE") {
      state.properties = state.properties.filter((p) => p.id !== pid);
      saveState(state);
      return { deleted: pid } as T;
    }
  }

  // FAVORITES
  if (path === "/api/favorites") {
    const items = state.properties
      .filter((p) => state.favorites.includes(p.id))
      .map((p) => ({ property: hydrateProp(p) }));
    return { items, property_ids: state.favorites } as T;
  }
  if (path.startsWith("/api/favorites/")) {
    const pid = path.split("/").pop()!;
    if (method === "POST" && !state.favorites.includes(pid)) state.favorites.push(pid);
    if (method === "DELETE") state.favorites = state.favorites.filter((id) => id !== pid);
    saveState(state);
    return { ok: true } as T;
  }

  // SAVED SEARCHES
  if (path === "/api/saved-searches") {
    if (method === "GET") return { items: state.savedSearches } as T;
    if (method === "POST") {
      const ss = {
        id: `ss-${Date.now()}`,
        name: body.name,
        criteria: body.criteria || {},
        is_active: true,
        email_alerts: body.email_alerts ?? true,
        created_at: new Date().toISOString(),
      };
      state.savedSearches.unshift(ss);
      saveState(state);
      return ss as T;
    }
  }
  if (path.endsWith("/toggle") && path.startsWith("/api/saved-searches/")) {
    const sid = path.split("/")[3];
    state.savedSearches = state.savedSearches.map((s) => (s.id === sid ? { ...s, is_active: !s.is_active } : s));
    saveState(state);
    return { ok: true } as T;
  }
  if (path.startsWith("/api/saved-searches/") && method === "DELETE") {
    const sid = path.split("/").pop()!;
    state.savedSearches = state.savedSearches.filter((s) => s.id !== sid);
    saveState(state);
    return { ok: true } as T;
  }

  // ALERTS
  if (path === "/api/alerts") {
    return { items: state.alerts, unread_count: state.alerts.filter((a) => !a.is_read).length } as T;
  }
  if (path === "/api/alerts/read-all" && method === "POST") {
    state.alerts = state.alerts.map((a) => ({ ...a, is_read: true }));
    saveState(state);
    return { ok: true } as T;
  }
  if (path.startsWith("/api/alerts/") && path.endsWith("/read") && method === "PATCH") {
    const aid = path.split("/")[3];
    state.alerts = state.alerts.map((a) => (a.id === aid ? { ...a, is_read: true } : a));
    saveState(state);
    return { ok: true } as T;
  }

  // VISITS
  if (path === "/api/visits" && method === "GET") {
    const items = state.visits.map((v) => ({ ...v, property_image: resolveImg(v.property_image) }));
    return {
      items,
      summary: {
        total: items.length,
        confirmed_count: items.filter((v) => v.status === "confirmee").length,
        pending_count: items.filter((v) => v.status === "planifiee").length,
      },
    } as T;
  }
  if (path.startsWith("/api/visits/property/")) {
    const pid = path.split("/").pop()!;
    const active = state.visits.filter((v) => v.property_id === pid && (v.status === "planifiee" || v.status === "confirmee"));
    const uid = user?.id || "u-client-1";
    return {
      booked_slots: active.map((v) => ({
        scheduled_start: v.scheduled_start,
        scheduled_end: v.scheduled_end,
        status: v.status,
        is_mine: v.client_id === uid,
      })),
      my_visits: active
        .filter((v) => v.client_id === uid)
        .map((v) => ({
          id: v.id,
          scheduled_start: v.scheduled_start,
          scheduled_end: v.scheduled_end,
          status: v.status,
          notes: v.notes,
          agent_name: v.agent_name,
          agent_phone: v.agent_phone,
        })),
    } as T;
  }
  if (path === "/api/visits" && method === "POST") {
    const prop = state.properties.find((p) => p.id === body.property_id);
    if (!prop) throw new Error("Bien introuvable");
    const newStart = new Date(body.scheduled_start).getTime();
    const newEnd = new Date(body.scheduled_end).getTime();
    const overlap = state.visits.find(
      (v) =>
        v.property_id === prop.id &&
        (v.status === "planifiee" || v.status === "confirmee") &&
        new Date(v.scheduled_start).getTime() < newEnd &&
        new Date(v.scheduled_end).getTime() > newStart
    );
    if (overlap) {
      throw new Error("Créneau indisponible : une visite existe déjà sur ce créneau pour ce bien.");
    }
    const created = {
      id: `visit-${Date.now()}`,
      property_id: prop.id,
      property_title: prop.title,
      property_city: prop.city,
      property_neighborhood: prop.neighborhood,
      property_address: prop.address,
      property_price_mad: prop.price_mad,
      property_transaction_type: prop.transaction_type,
      property_image: prop.images[0] || "/images/hero-villa-anfa.jpg",
      agent_id: prop.agent?.id || "ag-casa",
      agent_name: prop.agent?.full_name || "Amine Mansouri",
      agent_phone: prop.agent?.phone || "+212 660 40 55 10",
      agent_email: prop.agent?.email || "agent.casa@atlasimmo.ma",
      agency_name: prop.agency?.name || "AtlasImmo Casablanca Prestige",
      client_id: user?.id || "u-client-1",
      client_name: user?.full_name || "Salma El Amrani",
      client_email: user?.email || "client@atlasimmo.ma",
      scheduled_start: body.scheduled_start,
      scheduled_end: body.scheduled_end,
      status: "planifiee",
      notes: body.notes || null,
      created_at: new Date().toISOString(),
    };
    state.visits.unshift(created);
    saveState(state);
    return created as T;
  }
  if (path.startsWith("/api/visits/") && path.endsWith("/status") && method === "PATCH") {
    const vid = path.split("/")[3];
    state.visits = state.visits.map((v) => (v.id === vid ? { ...v, status: body.status } : v));
    saveState(state);
    return { id: vid, status: body.status } as T;
  }

  // TRANSACTIONS
  if (path === "/api/transactions") {
    if (method === "GET") return { items: state.transactions } as T;
    if (method === "POST") {
      const prop = state.properties.find((p) => p.id === body.property_id);
      if (!prop) throw new Error("Bien introuvable");
      prop.status = "reserve";
      const tx = {
        id: `tx-${Date.now()}`,
        property_id: prop.id,
        property_title: prop.title,
        property_status: "reserve",
        client_name: "Salma El Amrani",
        transaction_type: prop.transaction_type,
        amount_mad: Number(body.amount_mad || prop.price_mad),
        commission_mad: Number(body.commission_mad || 0),
        status: "en_cours",
        signed_at: null,
      };
      state.transactions.unshift(tx);
      saveState(state);
      return tx as T;
    }
  }
  if (path.startsWith("/api/transactions/") && path.endsWith("/status") && method === "PATCH") {
    const tid = path.split("/")[3];
    const tx = state.transactions.find((t) => t.id === tid);
    if (tx) {
      tx.status = body.status;
      const prop = state.properties.find((p) => p.id === tx.property_id);
      if (prop) {
        if (body.status === "finalisee") {
          prop.status = prop.transaction_type === "location" ? "loue" : "vendu";
          tx.signed_at = new Date().toISOString();
        } else if (body.status === "annulee") {
          prop.status = "disponible";
        }
        tx.property_status = prop.status;
      }
      saveState(state);
    }
    return (tx || { id: tid, status: body.status }) as T;
  }

  // SUPERVISION DEMO
  if (path === "/api/supervision/status") {
    return {
      postgres: { healthy: true, properties_count: state.properties.length },
      elasticsearch: { healthy: true, cluster_status: "green", properties_count: state.properties.length, percolators_count: state.savedSearches.length },
      worker: { status: "running (demo)", reachable: true, processed_total: state.properties.length, retried_total: 0, dead_lettered_total: 0, alerts_triggered_total: state.alerts.length, last_poll_at: new Date().toISOString() },
      outbox: { pending: 0, processing: 0, processed: state.properties.length, failed: 0, oldest_pending_age_sec: 0 },
      dead_letters: { unresolved: 0, total: 0 },
      sync_delta: 0,
      observability: { engine: "Aperçu Statique", duration_ms: 2.0 },
    } as T;
  }
  if (path === "/api/supervision/dead-letters" || path === "/api/supervision/outbox") {
    return { items: [] } as T;
  }
  if (path === "/api/supervision/consistency" || path === "/api/supervision/reindex") {
    return {
      in_sync: true,
      pg_count: state.properties.length,
      es_count: state.properties.length,
      missing_in_es_count: 0,
      extra_in_es_count: 0,
      indexed: state.properties.length,
      percolators_synced: state.savedSearches.length,
      duration_ms: 12,
      observability: { engine: "Aperçu Statique", duration_ms: 12 },
    } as T;
  }

  return {} as T;
}
