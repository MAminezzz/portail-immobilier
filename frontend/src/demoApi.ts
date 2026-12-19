import { GeoPoint, NeighborhoodSpec, PropertyItem, SearchFilters, SearchResponse, User } from "./types";

const STORAGE_KEY = "atlasimmo_gh_demo_deltas_v2";
const TARGET_DEMO_COUNT = 30000;

interface NeighborhoodConfig extends NeighborhoodSpec {
  vente_m2: number;
  loc_m2: number;
  weight: number;
}

function makePoly(lat: number, lon: number, rLat: number, rLon: number): GeoPoint[] {
  const pts: GeoPoint[] = [];
  for (let i = 0; i < 8; i++) {
    const angle = (2 * Math.PI * i) / 8;
    pts.push({
      lat: +(lat + rLat * Math.sin(angle)).toFixed(5),
      lon: +(lon + rLon * Math.cos(angle)).toFixed(5),
    });
  }
  return pts;
}

const NEIGHBORHOOD_SPECS: NeighborhoodConfig[] = [
  // Casablanca
  { id: "nb-01", city: "Casablanca", name: "Anfa", center_lat: 33.591, center_lon: -7.658, r_lat: 0.014, r_lon: 0.016, vente_m2: 27000, loc_m2: 145, weight: 10 },
  { id: "nb-02", city: "Casablanca", name: "Maârif", center_lat: 33.5815, center_lon: -7.6345, r_lat: 0.01, r_lon: 0.012, vente_m2: 18500, loc_m2: 110, weight: 10 },
  { id: "nb-03", city: "Casablanca", name: "Gauthier", center_lat: 33.5895, center_lon: -7.6285, r_lat: 0.008, r_lon: 0.01, vente_m2: 21500, loc_m2: 125, weight: 8 },
  { id: "nb-04", city: "Casablanca", name: "Aïn Diab", center_lat: 33.596, center_lon: -7.685, r_lat: 0.013, r_lon: 0.015, vente_m2: 25500, loc_m2: 140, weight: 9 },
  { id: "nb-05", city: "Casablanca", name: "Sidi Maârouf", center_lat: 33.537, center_lon: -7.648, r_lat: 0.014, r_lon: 0.016, vente_m2: 13200, loc_m2: 85, weight: 8 },
  { id: "nb-06", city: "Casablanca", name: "Hay Hassani", center_lat: 33.562, center_lon: -7.674, r_lat: 0.015, r_lon: 0.017, vente_m2: 11800, loc_m2: 72, weight: 8 },
  // Rabat
  { id: "nb-07", city: "Rabat", name: "Agdal", center_lat: 33.997, center_lon: -6.851, r_lat: 0.011, r_lon: 0.013, vente_m2: 21000, loc_m2: 120, weight: 9 },
  { id: "nb-08", city: "Rabat", name: "Hay Riad", center_lat: 33.956, center_lon: -6.872, r_lat: 0.015, r_lon: 0.017, vente_m2: 23500, loc_m2: 130, weight: 10 },
  { id: "nb-09", city: "Rabat", name: "Souissi", center_lat: 33.972, center_lon: -6.834, r_lat: 0.016, r_lon: 0.018, vente_m2: 26500, loc_m2: 145, weight: 8 },
  { id: "nb-10", city: "Rabat", name: "Hassan", center_lat: 34.018, center_lon: -6.829, r_lat: 0.01, r_lon: 0.012, vente_m2: 17500, loc_m2: 102, weight: 7 },
  // Marrakech
  { id: "nb-11", city: "Marrakech", name: "Guéliz", center_lat: 31.634, center_lon: -8.012, r_lat: 0.011, r_lon: 0.013, vente_m2: 17800, loc_m2: 108, weight: 10 },
  { id: "nb-12", city: "Marrakech", name: "Hivernage", center_lat: 31.622, center_lon: -8.008, r_lat: 0.01, r_lon: 0.012, vente_m2: 22000, loc_m2: 135, weight: 8 },
  { id: "nb-13", city: "Marrakech", name: "Palmeraie", center_lat: 31.674, center_lon: -7.962, r_lat: 0.02, r_lon: 0.024, vente_m2: 24500, loc_m2: 142, weight: 8 },
  { id: "nb-14", city: "Marrakech", name: "Médina", center_lat: 31.6295, center_lon: -7.989, r_lat: 0.012, r_lon: 0.012, vente_m2: 19500, loc_m2: 120, weight: 7 },
  { id: "nb-15", city: "Marrakech", name: "Targa", center_lat: 31.649, center_lon: -8.046, r_lat: 0.014, r_lon: 0.016, vente_m2: 12900, loc_m2: 78, weight: 7 },
  // Tanger
  { id: "nb-16", city: "Tanger", name: "Malabata", center_lat: 35.774, center_lon: -5.772, r_lat: 0.013, r_lon: 0.016, vente_m2: 19200, loc_m2: 112, weight: 9 },
  { id: "nb-17", city: "Tanger", name: "Centre Ville", center_lat: 35.779, center_lon: -5.804, r_lat: 0.01, r_lon: 0.012, vente_m2: 15800, loc_m2: 95, weight: 8 },
  { id: "nb-18", city: "Tanger", name: "Iberia", center_lat: 35.782, center_lon: -5.818, r_lat: 0.009, r_lon: 0.011, vente_m2: 18400, loc_m2: 108, weight: 7 },
  { id: "nb-19", city: "Tanger", name: "Mesnana", center_lat: 35.752, center_lon: -5.839, r_lat: 0.014, r_lon: 0.016, vente_m2: 11200, loc_m2: 70, weight: 7 },
  // Agadir
  { id: "nb-20", city: "Agadir", name: "Founty", center_lat: 30.402, center_lon: -9.596, r_lat: 0.012, r_lon: 0.014, vente_m2: 16500, loc_m2: 96, weight: 8 },
  { id: "nb-21", city: "Agadir", name: "Talborjt", center_lat: 30.422, center_lon: -9.597, r_lat: 0.01, r_lon: 0.012, vente_m2: 12400, loc_m2: 76, weight: 6 },
  { id: "nb-22", city: "Agadir", name: "Hay Mohammadi", center_lat: 30.425, center_lon: -9.555, r_lat: 0.013, r_lon: 0.015, vente_m2: 11600, loc_m2: 70, weight: 7 },
  { id: "nb-23", city: "Agadir", name: "Sonaba", center_lat: 30.396, center_lon: -9.588, r_lat: 0.011, r_lon: 0.013, vente_m2: 17200, loc_m2: 102, weight: 7 },
  // Fès
  { id: "nb-24", city: "Fès", name: "Ville Nouvelle", center_lat: 34.036, center_lon: -5.004, r_lat: 0.012, r_lon: 0.014, vente_m2: 11500, loc_m2: 72, weight: 7 },
  { id: "nb-25", city: "Fès", name: "Route d'Immouzzer", center_lat: 33.998, center_lon: -5.012, r_lat: 0.015, r_lon: 0.017, vente_m2: 12200, loc_m2: 76, weight: 7 },
  { id: "nb-26", city: "Fès", name: "Fès El Bali", center_lat: 34.063, center_lon: -4.976, r_lat: 0.011, r_lon: 0.013, vente_m2: 13500, loc_m2: 85, weight: 6 },
  { id: "nb-27", city: "Fès", name: "Narjiss", center_lat: 34.018, center_lon: -4.985, r_lat: 0.012, r_lon: 0.014, vente_m2: 9600, loc_m2: 60, weight: 6 },
  // Meknès
  { id: "nb-28", city: "Meknès", name: "Hamria", center_lat: 33.8935, center_lon: -5.547, r_lat: 0.011, r_lon: 0.013, vente_m2: 9800, loc_m2: 62, weight: 5 },
  { id: "nb-29", city: "Meknès", name: "Marjane", center_lat: 33.868, center_lon: -5.568, r_lat: 0.013, r_lon: 0.015, vente_m2: 8800, loc_m2: 55, weight: 5 },
  // Tétouan
  { id: "nb-30", city: "Tétouan", name: "Martil", center_lat: 35.6165, center_lon: -5.2755, r_lat: 0.011, r_lon: 0.013, vente_m2: 11500, loc_m2: 75, weight: 5 },
  { id: "nb-31", city: "Tétouan", name: "Wilaya", center_lat: 35.573, center_lon: -5.368, r_lat: 0.01, r_lon: 0.012, vente_m2: 10800, loc_m2: 68, weight: 4 },
].map((s) => ({
  id: s.id,
  city: s.city,
  name: s.name,
  center_lat: s.center_lat,
  center_lon: s.center_lon,
  polygon: makePoly(s.center_lat, s.center_lon, s.r_lat, s.r_lon),
  vente_m2: s.vente_m2,
  loc_m2: s.loc_m2,
  weight: s.weight,
}));

const LOCAL_IMAGES_BY_TYPE: Record<string, string[]> = {
  appartement: [
    "/images/hero-salon-rabat.jpg",
    "/images/col-appart-meuble.jpg",
    "/images/gal-salon-luxe.jpg",
    "/images/gal-cuisine-design.jpg",
    "/images/gal-loft-lumineux.jpg",
    "/images/gal-suite-parentale.jpg",
  ],
  villa: [
    "/images/hero-villa-anfa.jpg",
    "/images/hero-villa-tanger.jpg",
    "/images/col-villa-piscine.jpg",
    "/images/gal-villa-facade.jpg",
    "/images/gal-terrasse-piscine.jpg",
  ],
  riad: [
    "/images/hero-riad-marrakech.jpg",
    "/images/col-riad-patio.jpg",
    "/images/gal-chambre-riad.jpg",
    "/images/gal-terrasse-piscine.jpg",
  ],
  duplex: [
    "/images/col-duplex-design.jpg",
    "/images/gal-loft-lumineux.jpg",
    "/images/gal-salon-luxe.jpg",
    "/images/gal-suite-parentale.jpg",
    "/images/gal-cuisine-design.jpg",
  ],
  studio: [
    "/images/gal-studio-cosy.jpg",
    "/images/col-appart-meuble.jpg",
    "/images/gal-cuisine-design.jpg",
  ],
  bureau: [
    "/images/gal-loft-lumineux.jpg",
    "/images/gal-salon-luxe.jpg",
    "/images/hero-salon-rabat.jpg",
  ],
  terrain: [
    "/images/gal-terrasse-piscine.jpg",
    "/images/gal-villa-facade.jpg",
    "/images/col-villa-piscine.jpg",
  ],
};

const DEMO_ACCOUNTS_INTERNAL: Record<string, { user: User; password: string }> = {
  "client@atlasimmo.ma": {
    password: "AtlasClient2026!",
    user: {
      id: "u-client-1",
      email: "client@atlasimmo.ma",
      full_name: "Salma El Amrani",
      phone: "+212 661 11 22 33",
      role: "client",
    },
  },
  "agent.casa@atlasimmo.ma": {
    password: "AtlasAgent2026!",
    user: {
      id: "u-agent-casa",
      email: "agent.casa@atlasimmo.ma",
      full_name: "Amine Mansouri",
      phone: "+212 660 40 55 10",
      role: "agent",
      agent_id: "ag-casa",
      agency_id: "agency-casa",
    },
  },
  "agent.rabat@atlasimmo.ma": {
    password: "AtlasAgent2026!",
    user: {
      id: "u-agent-rabat",
      email: "agent.rabat@atlasimmo.ma",
      full_name: "Mouad Benali",
      phone: "+212 660 41 55 11",
      role: "agent",
      agent_id: "ag-rabat",
      agency_id: "agency-rabat",
    },
  },
  "agent.marrakech@atlasimmo.ma": {
    password: "AtlasAgent2026!",
    user: {
      id: "u-agent-marrakech",
      email: "agent.marrakech@atlasimmo.ma",
      full_name: "Laila Naciri",
      phone: "+212 660 42 55 12",
      role: "agent",
      agent_id: "ag-marrakech",
      agency_id: "agency-marrakech",
    },
  },
  "agent.tanger@atlasimmo.ma": {
    password: "AtlasAgent2026!",
    user: {
      id: "u-agent-tanger",
      email: "agent.tanger@atlasimmo.ma",
      full_name: "Hamza El Fassi",
      phone: "+212 660 43 55 13",
      role: "agent",
      agent_id: "ag-tanger",
      agency_id: "agency-tanger",
    },
  },
  "agent.agadir@atlasimmo.ma": {
    password: "AtlasAgent2026!",
    user: {
      id: "u-agent-agadir",
      email: "agent.agadir@atlasimmo.ma",
      full_name: "Sanaa Oukili",
      phone: "+212 660 44 55 14",
      role: "agent",
      agent_id: "ag-agadir",
      agency_id: "agency-agadir",
    },
  },
  "agent.fes@atlasimmo.ma": {
    password: "AtlasAgent2026!",
    user: {
      id: "u-agent-fes",
      email: "agent.fes@atlasimmo.ma",
      full_name: "Driss Tahiri",
      phone: "+212 660 45 55 15",
      role: "agent",
      agent_id: "ag-fes",
      agency_id: "agency-fes",
    },
  },
  "admin@atlasimmo.ma": {
    password: "AtlasAdmin2026!",
    user: {
      id: "u-admin-1",
      email: "admin@atlasimmo.ma",
      full_name: "Karim Benjelloun (Admin)",
      phone: "+212 661 00 00 01",
      role: "admin",
    },
  },
};

const REGISTERED_USERS_KEY = "atlasimmo_gh_registered_users_v1";

function getRegisteredUsers(): Record<string, { user: User; password: string }> {
  try {
    const raw = localStorage.getItem(REGISTERED_USERS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveRegisteredUser(email: string, entry: { user: User; password: string }): void {
  const all = getRegisteredUsers();
  all[email] = entry;
  localStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(all));
}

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

const ADJECTIVES = [
  "lumineux",
  "haut standing",
  "rénové avec goût",
  "contemporain",
  "spacieux",
  "d'exception",
  "avec vue dégagée",
  "calme et ensoleillé",
  "prestige",
  "moderne",
];

const STREETS = [
  "Boulevard Mohammed V",
  "Avenue Hassan II",
  "Boulevard d'Anfa",
  "Avenue des FAR",
  "Boulevard Zerktouni",
  "Avenue Mohammed VI",
  "Rue de la Liberté",
  "Avenue Al Massira",
];

const TYPE_LABELS: Record<string, string> = {
  appartement: "Appartement",
  villa: "Villa",
  riad: "Riad",
  duplex: "Duplex",
  studio: "Studio",
  bureau: "Bureau",
  terrain: "Terrain",
};

interface CompactRecord {
  idx: number;
  id: string;
  nbIdx: number;
  tx: "vente" | "location";
  type: string;
  status: string;
  price: number;
  surface: number;
  m2: number;
  rooms: number;
  bedrooms: number;
  bathrooms: number;
  floor: number | null;
  pool: boolean;
  garden: boolean;
  parking: boolean;
  elevator: boolean;
  lat: number;
  lon: number;
  adjIdx: number;
  streetNum: number;
  streetIdx: number;
  daysAgo: number;
}

// Fast deterministic PRNG (Mulberry32) so all 30,000 items are reproducible in ~45ms
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let CACHED_RECORDS: CompactRecord[] | null = null;
let CACHED_MAP: Map<string, CompactRecord> | null = null;

function ensure30kRecords(): { list: CompactRecord[]; byId: Map<string, CompactRecord> } {
  if (CACHED_RECORDS && CACHED_MAP) {
    return { list: CACHED_RECORDS, byId: CACHED_MAP };
  }
  const rng = createRng(20260418);
  const totalWeight = NEIGHBORHOOD_SPECS.reduce((s, n) => s + n.weight, 0);
  const weightedNbIndex = (r: number) => {
    let acc = r * totalWeight;
    for (let i = 0; i < NEIGHBORHOOD_SPECS.length; i++) {
      acc -= NEIGHBORHOOD_SPECS[i].weight;
      if (acc <= 0) return i;
    }
    return 0;
  };
  const types = ["appartement", "villa", "riad", "duplex", "studio", "bureau", "terrain"];
  const typeWeights = [48, 15, 6, 10, 9, 7, 5];
  const pickType = (r: number) => {
    let acc = r * 100;
    for (let i = 0; i < types.length; i++) {
      acc -= typeWeights[i];
      if (acc <= 0) return types[i];
    }
    return "appartement";
  };

  const list: CompactRecord[] = new Array(TARGET_DEMO_COUNT);
  const byId = new Map<string, CompactRecord>();

  for (let i = 1; i <= TARGET_DEMO_COUNT; i++) {
    const nbIdx = weightedNbIndex(rng());
    const nb = NEIGHBORHOOD_SPECS[nbIdx];
    const tx: "vente" | "location" = rng() < 0.64 ? "vente" : "location";
    const pType =
      (nb.name === "Médina" || nb.name === "Fès El Bali") && rng() < 0.45
        ? "riad"
        : pickType(rng());

    let surface = 90;
    let rooms = 3;
    let bedrooms = 2;
    let bathrooms = 2;
    if (pType === "studio") {
      surface = +(28 + rng() * 27).toFixed(1);
      rooms = 1;
      bedrooms = 1;
      bathrooms = 1;
    } else if (pType === "appartement") {
      surface = +(55 + rng() * 140).toFixed(1);
      bedrooms = Math.max(1, Math.min(4, Math.floor(surface / 42)));
      rooms = bedrooms + 1;
      bathrooms = bedrooms <= 2 ? 1 : 2;
    } else if (pType === "duplex") {
      surface = +(120 + rng() * 160).toFixed(1);
      bedrooms = 3 + Math.floor(rng() * 3);
      rooms = bedrooms + 2;
      bathrooms = 2 + Math.floor(rng() * 2);
    } else if (pType === "villa") {
      surface = +(240 + rng() * 510).toFixed(1);
      bedrooms = 4 + Math.floor(rng() * 4);
      rooms = bedrooms + 2;
      bathrooms = 3 + Math.floor(rng() * 3);
    } else if (pType === "riad") {
      surface = +(140 + rng() * 280).toFixed(1);
      bedrooms = 3 + Math.floor(rng() * 5);
      rooms = bedrooms + 2;
      bathrooms = 3 + Math.floor(rng() * 3);
    } else if (pType === "bureau") {
      surface = +(45 + rng() * 275).toFixed(1);
      rooms = Math.max(2, Math.floor(surface / 35));
      bedrooms = 0;
      bathrooms = 1 + Math.floor(rng() * 2);
    } else {
      surface = +(180 + rng() * 1300).toFixed(1);
      rooms = 0;
      bedrooms = 0;
      bathrooms = 0;
    }

    const baseM2 = tx === "vente" ? nb.vente_m2 : nb.loc_m2;
    const mult =
      pType === "villa"
        ? 1.18
        : pType === "riad"
          ? 1.15
          : pType === "duplex"
            ? 1.08
            : pType === "studio"
              ? 1.06
              : pType === "bureau"
                ? 0.95
                : pType === "terrain"
                  ? tx === "vente"
                    ? 0.62
                    : 0.45
                  : 1.0;
    const noise = 0.84 + rng() * 0.34;
    const unitM2 = baseM2 * mult * noise;
    const price =
      tx === "vente"
        ? Math.max(220000, Math.round((unitM2 * surface) / 5000) * 5000)
        : Math.max(2500, Math.round((unitM2 * surface) / 250) * 250);
    const m2 = Math.round(price / surface);

    const rStatus = rng();
    const status = rStatus < 0.88 ? "disponible" : rStatus < 0.93 ? "reserve" : tx === "vente" ? "vendu" : "loue";

    const rAngle = rng() * 2 * Math.PI;
    const rDist = Math.sqrt(rng()) * 0.65;
    const spanLat = nb.polygon[2].lat - nb.center_lat;
    const spanLon = nb.polygon[2].lon - nb.center_lon;
    const lat = +(nb.center_lat + spanLat * rDist * Math.sin(rAngle)).toFixed(5);
    const lon = +(nb.center_lon + spanLon * rDist * Math.cos(rAngle)).toFixed(5);

    const pool = ((pType === "villa" || pType === "riad") && rng() < 0.55) || (pType === "duplex" && rng() < 0.15);
    const garden = pType === "villa" || pType === "riad" || rng() < 0.18;
    const elevator = (pType === "appartement" || pType === "duplex" || pType === "studio" || pType === "bureau") && rng() < 0.65;
    const parking = pType !== "terrain" && rng() < 0.72;
    const floor = pType === "villa" || pType === "riad" || pType === "terrain" ? null : 1 + Math.floor(rng() * 8);

    const id = `demo-prop-${String(i).padStart(5, "0")}`;
    const rec: CompactRecord = {
      idx: i,
      id,
      nbIdx,
      tx,
      type: pType,
      status,
      price,
      surface,
      m2,
      rooms,
      bedrooms,
      bathrooms,
      floor,
      pool,
      garden,
      parking,
      elevator,
      lat,
      lon,
      adjIdx: Math.floor(rng() * ADJECTIVES.length),
      streetNum: 4 + Math.floor(rng() * 236),
      streetIdx: Math.floor(rng() * STREETS.length),
      daysAgo: Math.floor(rng() * 120),
    };
    list[i - 1] = rec;
    byId.set(id, rec);
  }

  CACHED_RECORDS = list;
  CACHED_MAP = byId;
  return { list, byId };
}

function hydrateCompact(r: CompactRecord): PropertyItem {
  const nb = NEIGHBORHOOD_SPECS[r.nbIdx];
  const typeLabel = TYPE_LABELS[r.type] || "Bien";
  const adj = ADJECTIVES[r.adjIdx];
  const txLabel = r.tx === "vente" ? "à vendre" : "à louer";
  const street = `${r.streetNum} ${STREETS[r.streetIdx]}`;
  const imgsPool = LOCAL_IMAGES_BY_TYPE[r.type] || LOCAL_IMAGES_BY_TYPE.appartement;
  const start = r.idx % imgsPool.length;
  const images = [0, 1, 2].map((k) => imgsPool[(start + k) % imgsPool.length]);

  const ag = INITIAL_AGENTS[r.nbIdx % INITIAL_AGENTS.length];
  const agency = INITIAL_AGENCIES.find((a) => a.id === ag.agency_id) || INITIAL_AGENCIES[0];
  const owner = INITIAL_OWNERS[r.idx % INITIAL_OWNERS.length];

  return {
    id: r.id,
    reference_code: `MA-${nb.city.slice(0, 3).toUpperCase()}-${String(r.idx).padStart(5, "0")}`,
    title: `${typeLabel} ${adj} ${txLabel} à ${nb.name}, ${nb.city}`,
    description: `Magnifique ${typeLabel.toLowerCase()} de ${Math.round(r.surface)} m² situé au cœur du quartier ${nb.name} à ${nb.city} (${street}). Ce bien ${adj} offre ${r.rooms} pièces dont ${r.bedrooms} chambres avec prestations de standing.`,
    transaction_type: r.tx,
    property_type: r.type,
    status: r.status,
    price_mad: r.price,
    surface_m2: r.surface,
    price_per_m2: r.m2,
    rooms: r.rooms,
    bedrooms: r.bedrooms,
    bathrooms: r.bathrooms,
    floor: r.floor,
    has_elevator: r.elevator,
    has_parking: r.parking,
    has_garden: r.garden,
    has_pool: r.pool,
    city: nb.city,
    neighborhood_id: nb.id,
    neighborhood: nb.name,
    address: `${street}, ${nb.name}, ${nb.city}`,
    latitude: r.lat,
    longitude: r.lon,
    location: { lat: r.lat, lon: r.lon },
    images,
    agency_name: agency.name,
    agent_name: ag.full_name,
    agency: { id: agency.id, name: agency.name, city: agency.city, phone: agency.phone, email: agency.email },
    agent: { id: ag.id, full_name: ag.full_name, email: ag.email, phone: ag.phone, license_number: ag.license_number },
    owner: { id: owner.id, full_name: owner.full_name, owner_type: owner.owner_type },
    published_at: new Date(Date.now() - r.daysAgo * 86400000).toISOString(),
  };
}

interface DemoDeltas {
  createdProperties: PropertyItem[];
  updatedProperties: Record<string, Partial<PropertyItem>>;
  deletedPropertyIds: string[];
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
  notifications?: Array<{
    id: string;
    user_id: string;
    kind: string;
    title: string;
    message: string;
    property_id: string | null;
    visit_id: string | null;
    email_sent_at: string | null;
    is_read: boolean;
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

function createInitialDeltas(): DemoDeltas {
  const { list } = ensure30kRecords();
  const sampleAvail = list.filter((x) => x.status === "disponible").slice(0, 12);
  const pA = hydrateCompact(sampleAvail[0] || list[0]);
  const pB = hydrateCompact(sampleAvail[1] || list[1]);
  const pC = hydrateCompact(sampleAvail[2] || list[2]);

  const tomorrow = new Date(Date.now() + 86400000);
  tomorrow.setUTCHours(10, 0, 0, 0);
  const tomorrowEnd = new Date(tomorrow.getTime() + 3600000);

  return {
    createdProperties: [],
    updatedProperties: {},
    deletedPropertyIds: [],
    favorites: [pA.id, pB.id, pC.id],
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
    notifications: [],
    visits: [
      {
        id: "visit-demo-1",
        property_id: pA.id,
        property_title: pA.title,
        property_city: pA.city,
        property_neighborhood: pA.neighborhood,
        property_address: pA.address,
        property_price_mad: pA.price_mad,
        property_transaction_type: pA.transaction_type,
        property_image: pA.images[0],
        agent_id: pA.agent?.id || "ag-casa",
        agent_name: pA.agent?.full_name || "Amine Mansouri",
        agent_phone: pA.agent?.phone || "+212 660 40 55 10",
        agent_email: pA.agent?.email || "agent.casa@atlasimmo.ma",
        agency_name: pA.agency?.name || "AtlasImmo Casablanca Prestige",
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
        property_id: pB.id,
        property_title: pB.title,
        property_city: pB.city,
        property_neighborhood: pB.neighborhood,
        property_address: pB.address,
        property_price_mad: pB.price_mad,
        property_transaction_type: pB.transaction_type,
        property_image: pB.images[0],
        agent_id: pB.agent?.id || "ag-rabat",
        agent_name: pB.agent?.full_name || "Nadia Benali",
        agent_phone: pB.agent?.phone || "+212 660 41 55 11",
        agent_email: pB.agent?.email || "agent.rabat@atlasimmo.ma",
        agency_name: pB.agency?.name || "AtlasImmo Rabat Capitale",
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

function loadState(): DemoDeltas {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as DemoDeltas;
  } catch {
    // ignore corrupted storage
  }
  const init = createInitialDeltas();
  saveState(init);
  return init;
}

function saveState(state: DemoDeltas): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getDemoUser(): User | null {
  const token = localStorage.getItem("atlasimmo_token");
  if (!token) return null;
  if (token.startsWith("demo:")) {
    const email = token.slice(5);
    const reg = getRegisteredUsers();
    return (
      DEMO_ACCOUNTS_INTERNAL[email]?.user ||
      reg[email]?.user || { id: "u-custom", email, full_name: email.split("@")[0], role: "client" }
    );
  }
  return null;
}

function getPropertyById(id: string, state: DemoDeltas): PropertyItem | null {
  const created = state.createdProperties.find((p) => p.id === id);
  if (created) return created;
  if (state.deletedPropertyIds.includes(id)) return null;
  const { byId } = ensure30kRecords();
  const compact = byId.get(id);
  if (!compact) return null;
  const base = hydrateCompact(compact);
  const patch = state.updatedProperties[id];
  return patch ? { ...base, ...patch } : base;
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

function pointInPolygon(lat: number, lon: number, poly: GeoPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].lon;
    const yi = poly[i].lat;
    const xj = poly[j].lon;
    const yj = poly[j].lat;
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function normStr(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function matchesCompact(r: CompactRecord, f: SearchFilters, tokens: string[]): boolean {
  if (r.status !== "disponible") return false;
  const nb = NEIGHBORHOOD_SPECS[r.nbIdx];
  if (f.city && nb.city.toLowerCase() !== f.city.toLowerCase()) return false;
  if (f.neighborhood && nb.name.toLowerCase() !== f.neighborhood.toLowerCase()) return false;
  if (f.transaction_type && r.tx !== f.transaction_type) return false;
  if (f.property_type && r.type !== f.property_type) return false;
  if (f.min_price !== undefined && r.price < f.min_price) return false;
  if (f.max_price !== undefined && r.price > f.max_price) return false;
  if (f.min_surface !== undefined && r.surface < f.min_surface) return false;
  if (f.max_surface !== undefined && r.surface > f.max_surface) return false;
  if (f.min_rooms !== undefined && r.rooms < f.min_rooms) return false;
  if (f.has_pool && !r.pool) return false;
  if (f.has_garden && !r.garden) return false;
  if (f.has_parking && !r.parking) return false;
  if (f.has_elevator && !r.elevator) return false;
  if (f.center_lat !== undefined && f.center_lon !== undefined && f.radius_km !== undefined) {
    if (haversineKm(f.center_lat, f.center_lon, r.lat, r.lon) > f.radius_km) return false;
  }
  if (f.polygon && f.polygon.length >= 3) {
    if (!pointInPolygon(r.lat, r.lon, f.polygon)) return false;
  }
  if (tokens.length > 0) {
    const hay = normStr(`${TYPE_LABELS[r.type]} ${ADJECTIVES[r.adjIdx]} ${r.tx} ${nb.name} ${nb.city} ${r.pool ? "piscine" : ""} ${r.garden ? "jardin" : ""}`);
    for (const t of tokens) {
      const stem = t.slice(0, Math.max(3, t.length - 1));
      if (!hay.includes(stem)) return false;
    }
  }
  return true;
}

function matchesFullProp(p: PropertyItem, f: SearchFilters, tokens: string[]): boolean {
  if (p.status !== "disponible") return false;
  if (f.city && p.city.toLowerCase() !== f.city.toLowerCase()) return false;
  if (f.neighborhood && p.neighborhood.toLowerCase() !== f.neighborhood.toLowerCase()) return false;
  if (f.transaction_type && p.transaction_type !== f.transaction_type) return false;
  if (f.property_type && p.property_type !== f.property_type) return false;
  if (f.min_price !== undefined && p.price_mad < f.min_price) return false;
  if (f.max_price !== undefined && p.price_mad > f.max_price) return false;
  if (f.min_surface !== undefined && p.surface_m2 < f.min_surface) return false;
  if (f.max_surface !== undefined && p.surface_m2 > f.max_surface) return false;
  if (f.min_rooms !== undefined && p.rooms < f.min_rooms) return false;
  if (f.has_pool && !p.has_pool) return false;
  if (f.has_garden && !p.has_garden) return false;
  if (f.has_parking && !p.has_parking) return false;
  if (f.has_elevator && !p.has_elevator) return false;
  if (f.center_lat !== undefined && f.center_lon !== undefined && f.radius_km !== undefined) {
    if (haversineKm(f.center_lat, f.center_lon, p.location.lat, p.location.lon) > f.radius_km) return false;
  }
  if (f.polygon && f.polygon.length >= 3) {
    if (!pointInPolygon(p.location.lat, p.location.lon, f.polygon)) return false;
  }
  if (tokens.length > 0) {
    const hay = normStr(`${p.title} ${p.description} ${p.city} ${p.neighborhood} ${p.property_type}`);
    for (const t of tokens) {
      if (!hay.includes(t.slice(0, Math.max(3, t.length - 1)))) return false;
    }
  }
  return true;
}

function toSortedBuckets(map: Map<string, number>) {
  return Array.from(map.entries())
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count);
}

function buildAnalytics30k(cityFilter?: string | null) {
  const { list } = ensure30kRecords();
  const makeSection = (tx: "vente" | "location") => {
    let total = 0;
    let sumM2 = 0;
    let sumMad = 0;
    const cityMap = new Map<string, { sumM2: number; count: number; sample: number[] }>();
    const nbMap = new Map<string, { city: string; nb: string; sumM2: number; minM2: number; maxM2: number; sumSurf: number; count: number }>();

    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (r.status !== "disponible" || r.tx !== tx) continue;
      const nb = NEIGHBORHOOD_SPECS[r.nbIdx];
      if (cityFilter && nb.city !== cityFilter) continue;

      total++;
      sumM2 += r.m2;
      sumMad += r.price;

      let c = cityMap.get(nb.city);
      if (!c) {
        c = { sumM2: 0, count: 0, sample: [] };
        cityMap.set(nb.city, c);
      }
      c.sumM2 += r.m2;
      c.count++;
      if (c.sample.length < 300) c.sample.push(r.m2);

      const nKey = `${nb.city}::${nb.name}`;
      let n = nbMap.get(nKey);
      if (!n) {
        n = { city: nb.city, nb: nb.name, sumM2: 0, minM2: r.m2, maxM2: r.m2, sumSurf: 0, count: 0 };
        nbMap.set(nKey, n);
      }
      n.sumM2 += r.m2;
      n.minM2 = Math.min(n.minM2, r.m2);
      n.maxM2 = Math.max(n.maxM2, r.m2);
      n.sumSurf += r.surface;
      n.count++;
    }

    const cities = Array.from(cityMap.entries()).map(([city, v]) => {
      v.sample.sort((a, b) => a - b);
      return {
        city,
        count: v.count,
        avg_price_m2: Math.round(v.sumM2 / v.count),
        median_price_m2: Math.round(v.sample[Math.floor(v.sample.length / 2)] || 0),
      };
    });

    const neighborhoods = Array.from(nbMap.values()).map((n) => ({
      city: n.city,
      neighborhood: n.nb,
      count: n.count,
      avg_price_m2: Math.round(n.sumM2 / n.count),
      min_price_m2: Math.round(n.minM2),
      max_price_m2: Math.round(n.maxM2),
      avg_surface: Math.round(n.sumSurf / n.count),
    }));

    return {
      total,
      avg_price_m2: total ? Math.round(sumM2 / total) : 0,
      avg_price_mad: total ? Math.round(sumMad / total) : 0,
      cities,
      neighborhoods,
    };
  };

  return { vente: makeSection("vente"), location: makeSection("location") };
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
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const reg = getRegisteredUsers();
    const entry = DEMO_ACCOUNTS_INTERNAL[email] || reg[email];
    if (!entry || entry.password !== password) {
      throw new Error("E-mail ou mot de passe incorrect.");
    }
    return { access_token: `demo:${email}`, user: entry.user } as T;
  }
  if (path === "/api/auth/register" && method === "POST") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const reg = getRegisteredUsers();
    if (DEMO_ACCOUNTS_INTERNAL[email] || reg[email]) {
      throw new Error("Un compte existe déjà avec cette adresse e-mail.");
    }
    const newUser: User = {
      id: `u-${Date.now()}`,
      email,
      full_name: String(body.full_name || "Nouveau Client"),
      phone: body.phone || null,
      role: "client",
    };
    saveRegisteredUser(email, { user: newUser, password });
    state.notifications = state.notifications || [];
    state.notifications.unshift({
      id: `notif-welcome-${Date.now()}`,
      user_id: newUser.id,
      kind: "welcome",
      title: `Bienvenue sur AtlasImmo, ${newUser.full_name} !`,
      message: `Votre compte personnel est prêt. Un e-mail de bienvenue a été envoyé à ${email} (en environnement serveur avec SMTP/Mailpit).`,
      property_id: null,
      visit_id: null,
      email_sent_at: new Date().toISOString(),
      is_read: false,
      created_at: new Date().toISOString(),
    });
    saveState(state);
    return { access_token: `demo:${email}`, user: newUser } as T;
  }
  if (path === "/api/auth/me") {
    if (!user) throw new Error("Session expirée");
    return user as T;
  }

  // ANALYTICS
  if (path === "/api/analytics/overview") {
    const { list } = ensure30kRecords();
    const availBase = list.filter((r) => r.status === "disponible").length;
    return {
      counts: {
        agencies: state.agencies.length,
        agents: state.agents.length,
        owners: 60,
        properties: list.length + state.createdProperties.length - state.deletedPropertyIds.length,
        available_properties: availBase + state.createdProperties.filter((p) => p.status === "disponible").length,
        visits: state.visits.length,
        transactions: state.transactions.length,
        neighborhoods: NEIGHBORHOOD_SPECS.length,
      },
    } as T;
  }
  if (path === "/api/analytics/price-per-m2") {
    return buildAnalytics30k(url.searchParams.get("city")) as T;
  }

  // REFERENCE
  if (path === "/api/reference/neighborhoods") {
    const cityFilter = url.searchParams.get("city");
    const items = cityFilter ? NEIGHBORHOOD_SPECS.filter((n) => n.city === cityFilter) : NEIGHBORHOOD_SPECS;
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

  // PROPERTIES SEARCH (30,000 items filtered in ~8ms!) & CRUD
  if (path === "/api/properties/search" && method === "POST") {
    const t0 = performance.now();
    const f = body as SearchFilters;
    const tokens = f.q ? normStr(f.q).split(/\s+/).filter(Boolean) : [];
    const { list } = ensure30kRecords();

    const deletedSet = new Set(state.deletedPropertyIds);
    const cityCounts = new Map<string, number>();
    const nbCounts = new Map<string, number>();
    const txCounts = new Map<string, number>();
    const typeCounts = new Map<string, number>();
    const nbGeoAgg = new Map<number, { count: number; sumLat: number; sumLon: number; sumPrice: number }>();

    const matchedExtra = state.createdProperties.filter((p) => matchesFullProp(p, f, tokens));
    const matchedCompact: CompactRecord[] = [];

    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (deletedSet.has(r.id)) continue;
      if (state.updatedProperties[r.id]?.status && state.updatedProperties[r.id].status !== "disponible") continue;
      if (!matchesCompact(r, f, tokens)) continue;
      matchedCompact.push(r);

      const nb = NEIGHBORHOOD_SPECS[r.nbIdx];
      cityCounts.set(nb.city, (cityCounts.get(nb.city) || 0) + 1);
      nbCounts.set(nb.name, (nbCounts.get(nb.name) || 0) + 1);
      txCounts.set(r.tx, (txCounts.get(r.tx) || 0) + 1);
      typeCounts.set(r.type, (typeCounts.get(r.type) || 0) + 1);

      let g = nbGeoAgg.get(r.nbIdx);
      if (!g) {
        g = { count: 0, sumLat: 0, sumLon: 0, sumPrice: 0 };
        nbGeoAgg.set(r.nbIdx, g);
      }
      g.count++;
      g.sumLat += r.lat;
      g.sumLon += r.lon;
      g.sumPrice += r.price;
    }

    for (const p of matchedExtra) {
      cityCounts.set(p.city, (cityCounts.get(p.city) || 0) + 1);
      nbCounts.set(p.neighborhood, (nbCounts.get(p.neighborhood) || 0) + 1);
      txCounts.set(p.transaction_type, (txCounts.get(p.transaction_type) || 0) + 1);
      typeCounts.set(p.property_type, (typeCounts.get(p.property_type) || 0) + 1);
    }

    const map_clusters = Array.from(nbGeoAgg.entries()).map(([nbIdx, g]) => {
      const nb = NEIGHBORHOOD_SPECS[nbIdx];
      return {
        neighborhood: nb.name,
        city: nb.city,
        count: g.count,
        lat: +(g.sumLat / g.count).toFixed(5),
        lon: +(g.sumLon / g.count).toFixed(5),
        avg_price_mad: Math.round(g.sumPrice / g.count),
      };
    });

    if (f.sort_by === "price_asc") {
      matchedCompact.sort((a, b) => a.price - b.price);
    } else if (f.sort_by === "price_desc") {
      matchedCompact.sort((a, b) => b.price - a.price);
    } else if (f.sort_by === "surface_desc") {
      matchedCompact.sort((a, b) => b.surface - a.surface);
    } else if (f.sort_by === "newest") {
      matchedCompact.sort((a, b) => a.daysAgo - b.daysAgo);
    } else if (f.sort_by === "distance" && f.center_lat !== undefined && f.center_lon !== undefined) {
      matchedCompact.sort(
        (a, b) =>
          haversineKm(f.center_lat!, f.center_lon!, a.lat, a.lon) -
          haversineKm(f.center_lat!, f.center_lon!, b.lat, b.lon)
      );
    }

    const total = matchedExtra.length + matchedCompact.length;
    const page = f.page || 1;
    const pageSize = f.page_size || 18;
    const offset = (page - 1) * pageSize;

    const pageItems: PropertyItem[] = [];
    for (let i = offset; i < offset + pageSize && i < total; i++) {
      let item: PropertyItem;
      if (i < matchedExtra.length) {
        item = matchedExtra[i];
      } else {
        const rec = matchedCompact[i - matchedExtra.length];
        item = hydrateCompact(rec);
        const patch = state.updatedProperties[rec.id];
        if (patch) item = { ...item, ...patch };
      }
      if (f.center_lat !== undefined && f.center_lon !== undefined) {
        item.distance_km = +haversineKm(f.center_lat, f.center_lon, item.location.lat, item.location.lon).toFixed(2);
      }
      pageItems.push(item);
    }

    // Build exact map pins (ALL up to 1200, or up to 600 distributed sample pins when > 1200)
    const map_points: PropertyItem[] = [];
    if (total > 0) {
      for (const p of matchedExtra) {
        map_points.push(p);
      }
      const maxPins = total <= 1200 ? 1200 : 600;
      const step = matchedCompact.length > maxPins ? matchedCompact.length / maxPins : 1;
      for (let idx = 0; idx < matchedCompact.length && map_points.length < maxPins; idx += step) {
        const rec = matchedCompact[Math.floor(idx)];
        let item = hydrateCompact(rec);
        const patch = state.updatedProperties[rec.id];
        if (patch) item = { ...item, ...patch };
        map_points.push(item);
      }
    }

    const res: SearchResponse = {
      total,
      page,
      page_size: pageSize,
      items: pageItems,
      map_points,
      map_clusters,
      facets: {
        cities: toSortedBuckets(cityCounts),
        neighborhoods: toSortedBuckets(nbCounts),
        transaction_types: toSortedBuckets(txCounts),
        property_types: toSortedBuckets(typeCounts),
        rooms: [],
        price_ranges: [],
        avg_price_per_m2: {},
      },
      observability: {
        engine: "Catalogue 30 000 biens (Démo en ligne)",
        duration_ms: Math.max(1.2, +(performance.now() - t0).toFixed(2)),
      },
    };
    return res as T;
  }
  if (path === "/api/properties/map-pins" && method === "POST") {
    const t0 = performance.now();
    const f = body as SearchFilters & {
      north?: number;
      south?: number;
      east?: number;
      west?: number;
      limit?: number;
    };
    const tokens = f.q ? normStr(f.q).split(/\s+/).filter(Boolean) : [];
    const { list } = ensure30kRecords();
    const deletedSet = new Set(state.deletedPropertyIds);
    const hasBbox =
      typeof f.north === "number" &&
      typeof f.south === "number" &&
      typeof f.east === "number" &&
      typeof f.west === "number";
    const limit = Math.min(Math.max(Number(f.limit || 2500), 1), 3000);

    const inBox = (lat: number, lon: number) =>
      !hasBbox || (lat <= f.north! && lat >= f.south! && lon <= f.east! && lon >= f.west!);

    const matched: PropertyItem[] = [];
    for (const p of state.createdProperties) {
      if (matchesFullProp(p, f, tokens) && inBox(p.location.lat, p.location.lon)) {
        matched.push(p);
      }
    }
    let totalInBox = matched.length;
    const compactInBox: CompactRecord[] = [];
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (deletedSet.has(r.id)) continue;
      if (state.updatedProperties[r.id]?.status && state.updatedProperties[r.id].status !== "disponible") continue;
      if (!inBox(r.lat, r.lon)) continue;
      if (!matchesCompact(r, f, tokens)) continue;
      totalInBox++;
      compactInBox.push(r);
    }

    const step = compactInBox.length > limit ? compactInBox.length / limit : 1;
    for (let idx = 0; idx < compactInBox.length && matched.length < limit; idx += step) {
      const rec = compactInBox[Math.floor(idx)];
      let item = hydrateCompact(rec);
      const patch = state.updatedProperties[rec.id];
      if (patch) item = { ...item, ...patch };
      matched.push(item);
    }

    return {
      total: totalInBox,
      count: matched.length,
      items: matched,
      duration_ms: +(performance.now() - t0).toFixed(2),
    } as T;
  }

  if (path === "/api/properties/manage/mine") {
    const { list } = ensure30kRecords();
    const deletedSet = new Set(state.deletedPropertyIds);
    const items: PropertyItem[] = [...state.createdProperties];
    for (let i = 0; i < list.length && items.length < 30; i++) {
      const r = list[i];
      if (deletedSet.has(r.id)) continue;
      const base = hydrateCompact(r);
      const patch = state.updatedProperties[r.id];
      items.push(patch ? { ...base, ...patch } : base);
    }
    return { items } as T;
  }

  if (path === "/api/properties" && method === "POST") {
    const nb = NEIGHBORHOOD_SPECS.find((n) => n.id === body.neighborhood_id) || NEIGHBORHOOD_SPECS[0];
    const ag = state.agents[0];
    const agency = state.agencies[0];
    const owner = state.owners.find((o) => o.id === body.owner_id) || state.owners[0];
    const newProp: PropertyItem = {
      id: `demo-created-${Date.now()}`,
      reference_code: `MA-${nb.city.slice(0, 3).toUpperCase()}-${Math.floor(Math.random() * 9000 + 31000)}`,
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
    state.createdProperties.unshift(newProp);
    state.savedSearches
      .filter((s) => s.is_active && matchesFullProp(newProp, s.criteria, []))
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
    return newProp as T;
  }

  if (path.startsWith("/api/properties/")) {
    const pid = path.split("/").pop()!;
    if (method === "GET") {
      const prop = getPropertyById(pid, state);
      if (!prop) throw new Error("Bien introuvable");
      return prop as T;
    }
    if (method === "PUT") {
      const cIdx = state.createdProperties.findIndex((p) => p.id === pid);
      if (cIdx >= 0) {
        state.createdProperties[cIdx] = { ...state.createdProperties[cIdx], ...body };
        saveState(state);
        return state.createdProperties[cIdx] as T;
      }
      state.updatedProperties[pid] = { ...(state.updatedProperties[pid] || {}), ...body };
      saveState(state);
      return (getPropertyById(pid, state) || {}) as T;
    }
    if (method === "DELETE") {
      state.createdProperties = state.createdProperties.filter((p) => p.id !== pid);
      if (!state.deletedPropertyIds.includes(pid)) state.deletedPropertyIds.push(pid);
      saveState(state);
      return { deleted: pid } as T;
    }
  }

  // FAVORITES
  if (path === "/api/favorites") {
    const items = state.favorites
      .map((fid) => getPropertyById(fid, state))
      .filter((p): p is PropertyItem => p !== null)
      .map((p) => ({ property: p }));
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

      // Immediately match latest corresponding properties so user sees alerts work right away
      const { list } = ensure30kRecords();
      const tokens = ss.criteria?.q ? normStr(String(ss.criteria.q)).split(/\s+/).filter(Boolean) : [];
      let triggered = 0;
      for (let i = 0; i < list.length && triggered < 3; i++) {
        const r = list[i];
        if (!matchesCompact(r, ss.criteria || {}, tokens)) continue;
        const prop = hydrateCompact(r);
        state.alerts.unshift({
          id: `alert-${Date.now()}-${i}`,
          saved_search_id: ss.id,
          saved_search_name: ss.name,
          property_id: prop.id,
          property_title: prop.title,
          property_city: prop.city,
          property_neighborhood: prop.neighborhood,
          price_mad: prop.price_mad,
          transaction_type: prop.transaction_type,
          is_read: false,
          email_sent_at: ss.email_alerts ? new Date().toISOString() : null,
          created_at: new Date().toISOString(),
        });
        triggered++;
      }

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

  // ALERTS & CLIENT NOTIFICATIONS
  if (path === "/api/alerts") {
    const uid = user?.id;
    const notifications = (state.notifications || []).filter((n) => !uid || n.user_id === uid);
    const unread_count =
      state.alerts.filter((a) => !a.is_read).length + notifications.filter((n) => !n.is_read).length;
    return { items: state.alerts, notifications, unread_count } as T;
  }
  if (path === "/api/alerts/read-all" && method === "POST") {
    state.alerts = state.alerts.map((a) => ({ ...a, is_read: true }));
    state.notifications = (state.notifications || []).map((n) =>
      !user || n.user_id === user.id ? { ...n, is_read: true } : n
    );
    saveState(state);
    return { ok: true } as T;
  }
  if (path.startsWith("/api/alerts/notifications/") && path.endsWith("/read") && method === "PATCH") {
    const nid = path.split("/")[4];
    state.notifications = (state.notifications || []).map((n) => (n.id === nid ? { ...n, is_read: true } : n));
    saveState(state);
    return { id: nid, is_read: true } as T;
  }
  if (path.startsWith("/api/alerts/") && path.endsWith("/read") && method === "PATCH") {
    const aid = path.split("/")[3];
    state.alerts = state.alerts.map((a) => (a.id === aid ? { ...a, is_read: true } : a));
    saveState(state);
    return { ok: true } as T;
  }

  // VISITS
  if (path === "/api/visits" && method === "GET") {
    return {
      items: state.visits,
      summary: {
        total: state.visits.length,
        confirmed_count: state.visits.filter((v) => v.status === "confirmee").length,
        pending_count: state.visits.filter((v) => v.status === "planifiee").length,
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
    const prop = getPropertyById(body.property_id, state);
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
    const slotTxt = new Date(created.scheduled_start).toLocaleString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    state.notifications = state.notifications || [];
    state.notifications.unshift({
      id: `notif-visit-req-${Date.now()}`,
      user_id: created.client_id,
      kind: "visit_requested",
      title: `Réservation de visite enregistrée — ${prop.title}`,
      message: `Votre demande pour le ${slotTxt} (${prop.neighborhood}, ${prop.city}) avec ${created.agent_name} est en attente. Un e-mail récapitulatif a été envoyé à ${created.client_email}.`,
      property_id: prop.id,
      visit_id: created.id,
      email_sent_at: new Date().toISOString(),
      is_read: false,
      created_at: new Date().toISOString(),
    });
    saveState(state);
    return created as T;
  }
  if (path.startsWith("/api/visits/") && path.endsWith("/status") && method === "PATCH") {
    const vid = path.split("/")[3];
    const visit = state.visits.find((v) => v.id === vid);
    state.visits = state.visits.map((v) => (v.id === vid ? { ...v, status: body.status } : v));
    if (visit && (body.status === "confirmee" || body.status === "annulee" || body.status === "terminee")) {
      const slotTxt = new Date(visit.scheduled_start).toLocaleString("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
      const meta: Record<string, { kind: string; title: string; message: string }> = {
        confirmee: {
          kind: "visit_confirmed",
          title: `Visite acceptée et confirmée — ${visit.property_title}`,
          message: `Votre conseiller ${visit.agent_name} a confirmé votre visite du ${slotTxt} (${visit.property_address}). Un e-mail de confirmation a été envoyé à ${visit.client_email}.`,
        },
        annulee: {
          kind: "visit_cancelled",
          title: `Visite annulée — ${visit.property_title}`,
          message: `Votre visite prévue le ${slotTxt} (${visit.property_neighborhood}, ${visit.property_city}) a été annulée. Un e-mail d'information a été envoyé à ${visit.client_email}.`,
        },
        terminee: {
          kind: "visit_completed",
          title: `Visite effectuée — ${visit.property_title}`,
          message: `Merci pour votre visite du ${slotTxt} avec ${visit.agent_name}.`,
        },
      };
      const m = meta[body.status];
      state.notifications = state.notifications || [];
      state.notifications.unshift({
        id: `notif-visit-${Date.now()}`,
        user_id: visit.client_id,
        kind: m.kind,
        title: m.title,
        message: m.message,
        property_id: visit.property_id,
        visit_id: visit.id,
        email_sent_at: new Date().toISOString(),
        is_read: false,
        created_at: new Date().toISOString(),
      });
    }
    saveState(state);
    return { id: vid, status: body.status } as T;
  }

  // TRANSACTIONS
  if (path === "/api/transactions") {
    if (method === "GET") return { items: state.transactions } as T;
    if (method === "POST") {
      const prop = getPropertyById(body.property_id, state);
      if (!prop) throw new Error("Bien introuvable");
      state.updatedProperties[prop.id] = { ...(state.updatedProperties[prop.id] || {}), status: "reserve" };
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
      const prop = getPropertyById(tx.property_id, state);
      if (prop) {
        const newSt =
          body.status === "finalisee"
            ? prop.transaction_type === "location"
              ? "loue"
              : "vendu"
            : body.status === "annulee"
              ? "disponible"
              : prop.status;
        if (newSt === "vendu" || newSt === "loue") tx.signed_at = new Date().toISOString();
        tx.property_status = newSt;
        state.updatedProperties[prop.id] = { ...(state.updatedProperties[prop.id] || {}), status: newSt };
      }
      saveState(state);
    }
    return (tx || { id: tid, status: body.status }) as T;
  }

  // SUPERVISION DEMO
  if (path === "/api/supervision/status") {
    return {
      postgres: { healthy: true, properties_count: TARGET_DEMO_COUNT },
      elasticsearch: { healthy: true, cluster_status: "green", properties_count: TARGET_DEMO_COUNT, percolators_count: state.savedSearches.length },
      worker: { status: "running (demo)", reachable: true, processed_total: TARGET_DEMO_COUNT, retried_total: 0, dead_lettered_total: 0, alerts_triggered_total: state.alerts.length, last_poll_at: new Date().toISOString() },
      outbox: { pending: 0, processing: 0, processed: TARGET_DEMO_COUNT, failed: 0, oldest_pending_age_sec: 0 },
      dead_letters: { unresolved: 0, total: 0 },
      sync_delta: 0,
      observability: { engine: "Catalogue 30 000 biens", duration_ms: 2.0 },
    } as T;
  }
  if (path === "/api/supervision/dead-letters" || path === "/api/supervision/outbox") {
    return { items: [] } as T;
  }
  if (path === "/api/supervision/consistency" || path === "/api/supervision/reindex") {
    return {
      in_sync: true,
      pg_count: TARGET_DEMO_COUNT,
      es_count: TARGET_DEMO_COUNT,
      missing_in_es_count: 0,
      extra_in_es_count: 0,
      indexed: TARGET_DEMO_COUNT,
      percolators_synced: state.savedSearches.length,
      duration_ms: 14,
      observability: { engine: "Catalogue 30 000 biens", duration_ms: 14 },
    } as T;
  }

  // ASSISTANT VIRTUEL PRIVÉ PAR UTILISATEUR
  if (path.startsWith("/api/assistant/")) {
    if (!user) {
      throw new Error("Accès privé requis : veuillez vous connecter pour accéder à votre assistant AtlasBot.");
    }
    const convStorageKey = `atlasimmo_demo_assistant_v1_${user.email.toLowerCase()}`;
    type DemoBotMsg = {
      id: string;
      role: "user" | "assistant";
      text: string;
      actions?: { label: string; to: string }[];
      properties?: unknown[];
      createdAt: string;
    };
    type DemoBotSession = {
      id: string;
      title: string;
      updatedAt: string;
      messages: DemoBotMsg[];
    };
    const makeWelcome = (): DemoBotSession => {
      const now = new Date().toISOString();
      return {
        id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: "Nouvelle discussion",
        updatedAt: now,
        messages: [
          {
            id: `m-welcome-${Date.now()}`,
            role: "assistant",
            text: `Bonjour **${user.full_name}** ! Je suis **AtlasBot**, votre conseiller virtuel privé sur AtlasImmo.\n\nCet espace est strictement personnel et rattaché à votre compte (${user.email}) : vos questions et l'historique complet de vos discussions restent privés.`,
            actions: [
              { label: "Explorer la carte", to: "/recherche" },
              { label: "Prix au m²", to: "/dashboard" },
            ],
            properties: [],
            createdAt: now,
          },
        ],
      };
    };
    const readUserSessions = (): DemoBotSession[] => {
      try {
        const rawStore = localStorage.getItem(convStorageKey);
        if (rawStore) {
          const parsed = JSON.parse(rawStore) as DemoBotSession[];
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore invalid storage
      }
      return [];
    };
    const writeUserSessions = (list: DemoBotSession[]) => {
      localStorage.setItem(convStorageKey, JSON.stringify(list.slice(0, 30)));
    };

    if (path === "/api/assistant/conversations" && method === "GET") {
      return { user_id: user.id, items: readUserSessions() } as T;
    }
    if (path === "/api/assistant/conversations" && method === "POST") {
      const created = makeWelcome();
      const current = readUserSessions();
      writeUserSessions([created, ...current]);
      return created as T;
    }
    if (path.startsWith("/api/assistant/conversations/") && method === "DELETE") {
      const targetId = path.replace("/api/assistant/conversations/", "");
      const current = readUserSessions();
      const remaining = current.filter((s) => s.id !== targetId);
      if (remaining.length === current.length) {
        throw new Error("Conversation introuvable ou accès refusé.");
      }
      writeUserSessions(remaining);
      return { deleted: true, id: targetId } as T;
    }
    if (path === "/api/assistant/chat" && method === "POST") {
      const raw = String(body.message || "").trim();
      const n = normStr(raw);
      const sessions = readUserSessions();
      let target = body.conversation_id ? sessions.find((s) => s.id === body.conversation_id) : undefined;
      if (body.conversation_id && !target) {
        throw new Error("Conversation introuvable ou accès refusé.");
      }

      // Recover previous properties/criteria for follow-up questions
      let prevProps: Array<{
        id: string;
        title: string;
        city: string;
        neighborhood: string;
        address?: string;
        price_mad: number;
        surface_m2: number;
        transaction_type: string;
        image: string;
      }> = [];
      let prevCriteria: SearchFilters = {};
      if (target) {
        for (let idx = target.messages.length - 1; idx >= 0; idx--) {
          const msg = target.messages[idx] as DemoBotMsg & { meta?: { criteria?: SearchFilters } };
          if (msg.role === "assistant") {
            if (!prevProps.length && Array.isArray(msg.properties) && msg.properties.length > 0) {
              prevProps = msg.properties as typeof prevProps;
            }
            if (!Object.keys(prevCriteria).length && msg.meta?.criteria) {
              prevCriteria = msg.meta.criteria;
            }
          }
        }
      }

      const fmtMadVal = (v: number, tx?: string) =>
        `${Math.round(v).toLocaleString("fr-MA")} ${tx === "location" ? "MAD/mois" : "MAD"}`;

      const buildReply = (): {
        reply: string;
        actions: { label: string; to: string }[];
        properties: unknown[];
        intent: string;
        meta?: { criteria?: SearchFilters };
      } => {
        // 1. Follow-up on previously shown properties ("premier", "2eme")
        let ordIdx: number | null = null;
        if (/\b(premier|premiere|1er|1ere|numero 1|n°1)\b/.test(n)) ordIdx = 0;
        else if (/\b(deuxieme|2eme|2e|second|seconde|numero 2|n°2)\b/.test(n)) ordIdx = 1;
        else if (/\b(troisieme|3eme|3e|numero 3|n°3)\b/.test(n)) ordIdx = 2;

        if (ordIdx !== null && prevProps[ordIdx]) {
          const chosen = prevProps[ordIdx];
          return {
            reply: `### ${chosen.title}\n- **Localisation :** ${chosen.address ? `${chosen.address} — ` : ""}**${chosen.neighborhood}, ${chosen.city}**\n- **Prix :** **${fmtMadVal(chosen.price_mad, chosen.transaction_type)}**\n- **Surface :** ${chosen.surface_m2} m²`,
            actions: [
              { label: "Ouvrir la fiche & réserver une visite", to: `/biens/${chosen.id}` },
              { label: `Voir ${chosen.neighborhood} sur la carte`, to: `/recherche?city=${encodeURIComponent(chosen.city)}&neighborhood=${encodeURIComponent(chosen.neighborhood)}` },
            ],
            properties: [chosen],
            intent: "property_detail_followup",
            meta: { criteria: prevCriteria },
          };
        }

        // 2. Full personal data briefing
        if (/\b(mes donnees|mon compte|mon profil|mes informations|mes infos|qui suis|resume|tableau de bord|tout sur moi|mon espace)\b/.test(n)) {
          const myVisits = state.visits;
          const confirmed = myVisits.filter((v) => v.status === "confirmee").length;
          const pending = myVisits.filter((v) => v.status === "planifiee").length;
          const unreadAlerts = state.alerts.filter((a) => !a.is_read).length + (state.notifications || []).filter((nt) => !nt.is_read).length;
          return {
            reply:
              `### Synthèse de votre espace personnel (${user.full_name})\n` +
              `- **Identité :** \`${user.email}\` · Rôle : **${user.role.toUpperCase()}**\n` +
              `- **Visites :** **${myVisits.length}** (${confirmed} confirmée(s), ${pending} en attente)\n` +
              `- **Favoris :** **${state.favorites.length}** bien(s)\n` +
              `- **Recherches sauvegardées :** **${state.savedSearches.length}** alerte(s) active(s)\n` +
              `- **Alertes & Notifications :** **${unreadAlerts}** non lue(s)`,
            actions: [
              { label: "Mes visites", to: "/visites" },
              { label: "Mes alertes & favoris", to: "/favoris-alertes" },
              { label: "Explorer les biens", to: "/recherche" },
            ],
            properties: [],
            intent: "account_summary",
          };
        }

        if (/\b(visite|visites|rendez-vous|rdv|creneau|agenda)\b/.test(n)) {
          if (!state.visits.length) {
            return {
              reply: `Vous n'avez aucune visite enregistrée pour le moment sur **${user.email}**.`,
              actions: [{ label: "Trouver un bien à visiter", to: "/recherche" }],
              properties: [],
              intent: "visits_empty",
            };
          }
          const lines = state.visits.slice(0, 5).map(
            (v) => `- **${v.status}** — *${v.property_title}* (${v.property_neighborhood || ""}, ${v.property_city || ""}) · ${new Date(v.scheduled_start).toLocaleString("fr-FR")}`
          );
          return {
            reply: `### Vos visites (${state.visits.length})\n` + lines.join("\n"),
            actions: [{ label: "Ouvrir mon agenda", to: "/visites" }],
            properties: [],
            intent: "visits_user",
          };
        }

        if (/\b(favori|favoris|coup de coeur)\b/.test(n)) {
          const { list } = ensure30kRecords();
          const favProps = state.favorites
            .map((fid) => list.find((r) => r.id === fid))
            .filter(Boolean)
            .slice(0, 3)
            .map((r) => hydrateCompact(r!));
          return {
            reply: favProps.length
              ? `### Vos biens favoris (${state.favorites.length})\n` + favProps.map((f) => `- **${f.title}** — ${f.neighborhood}, ${f.city} (**${fmtMadVal(f.price_mad, f.transaction_type)}**)`).join("\n")
              : "Vous n'avez encore aucun favori enregistré.",
            actions: [{ label: "Ouvrir mes favoris", to: "/favoris-alertes" }],
            properties: favProps.map((h) => ({
              id: h.id,
              title: h.title,
              city: h.city,
              neighborhood: h.neighborhood,
              address: h.address,
              price_mad: h.price_mad,
              surface_m2: h.surface_m2,
              transaction_type: h.transaction_type,
              image: h.images[0],
            })),
            intent: "favorites_detail",
          };
        }

        if (/\b(alerte|alertes|notification|notifications|sauvegarde|percolator|email|mail)\b/.test(n)) {
          const unreadCount =
            state.alerts.filter((a) => !a.is_read).length +
            (state.notifications || []).filter((notif) => !notif.is_read).length;
          const ssLines = state.savedSearches.slice(0, 4).map((s) => `- **${s.name}** · E-mail : **${s.email_alerts ? "Activé" : "Désactivé"}**`);
          return {
            reply:
              `### Vos alertes & recherches (${user.email})\n` +
              `- **${state.savedSearches.length} recherche(s) sauvegardée(s)** · **${unreadCount} alerte(s)/notification(s) non lue(s)**\n` +
              ssLines.join("\n"),
            actions: [
              { label: "Voir mes alertes", to: "/favoris-alertes" },
              { label: "Créer une alerte", to: "/recherche" },
            ],
            properties: [],
            intent: "alerts_user",
          };
        }

        if (/\b(credit|emprunt|mensualite|simule|simulation|notaire|frais|taux|financement)\b/.test(n)) {
          const mMill = n.match(/(\d+(?:[.,]\d+)?)\s*(?:m\b|millions?)/);
          const principal = mMill ? Number(mMill[1].replace(",", ".")) * 1_000_000 : prevProps[0]?.price_mad || 2_000_000;
          const yearsM = n.match(/(\d{1,2})\s*ans?/);
          const years = yearsM ? Number(yearsM[1]) : 20;
          const r = 0.045 / 12;
          const months = years * 12;
          const monthly = (principal * r * (1 + r) ** months) / ((1 + r) ** months - 1);
          const fees = principal * 0.065;
          return {
            reply:
              `### Simulation financière au Maroc (${fmtMadVal(principal)})\n` +
              `| Poste | Estimation |\n|---|---|\n` +
              `| Montant (${years} ans à 4,50 %) | **${fmtMadVal(principal)}** |\n` +
              `| Mensualité estimée | **${fmtMadVal(monthly)} / mois** |\n` +
              `| Frais notaire & enregistrement (~6,5 %) | **${fmtMadVal(fees)}** |`,
            actions: [{ label: "Chercher dans ce budget", to: `/recherche?transaction_type=vente&max_price=${Math.round(principal)}` }],
            properties: [],
            intent: "financial_simulation",
          };
        }

        const cityList = ["Casablanca", "Rabat", "Marrakech", "Tanger", "Agadir", "Fès", "Meknès", "Tétouan"];
        const matchedCities: string[] = [];
        for (const c of cityList) {
          if (n.includes(normStr(c)) || (c === "Casablanca" && /\bcasa\b/.test(n))) {
            if (!matchedCities.includes(c)) matchedCities.push(c);
          }
        }
        let matchedCity = matchedCities[0];
        let matchedNb: string | undefined;
        for (const nb of NEIGHBORHOOD_SPECS) {
          if (n.includes(normStr(nb.name))) {
            matchedNb = nb.name;
            matchedCity = nb.city;
            break;
          }
        }

        if (/\b(compare|comparer|comparaison|difference|entre|vs)\b/.test(n) || /(prix.*m2|m2|moyen|statistique|marche|tendance)/.test(n)) {
          if (matchedCities.length >= 2 || /\b(compare|comparer|comparaison)\b/.test(n)) {
            const targets = matchedCities.length >= 2 ? matchedCities : ["Casablanca", "Rabat", "Marrakech", "Tanger"];
            const rows = targets.map((c) => {
              const an = buildAnalytics30k(c);
              return `| **${c}** | ${an.vente.avg_price_m2.toLocaleString("fr-MA")} | ${an.location.avg_price_m2.toLocaleString("fr-MA")} | ${(an.vente.total + an.location.total).toLocaleString("fr-MA")} |`;
            });
            return {
              reply: `### Comparatif du marché au m²\n| Ville | Vente (MAD/m²) | Location (MAD/m²/mois) | Annonces |\n|---|---|---|---|\n${rows.join("\n")}`,
              actions: [{ label: "Dashboard Prix au m²", to: "/dashboard" }],
              properties: [],
              intent: "city_comparison",
            };
          }
          const an = buildAnalytics30k(matchedCity || null);
          return {
            reply: `### Analyse du marché ${matchedCity ? `à **${matchedCity}**` : "au **Maroc (8 villes)**"}\n- **Vente :** ${an.vente.avg_price_m2.toLocaleString("fr-MA")} MAD/m² (${an.vente.total.toLocaleString("fr-MA")} biens)\n- **Location :** ${an.location.avg_price_m2.toLocaleString("fr-MA")} MAD/m²/mois (${an.location.total.toLocaleString("fr-MA")} biens)`,
            actions: [{ label: "Tableau des prix au m²", to: "/dashboard" }],
            properties: [],
            intent: "analytics",
          };
        }

        if (/\b(postgres|postgis|elasticsearch|architecture|outbox|percolator|base|sql|nosql|tp)\b/.test(n)) {
          return {
            reply:
              "### Architecture Hybride AtlasImmo\n- **PostgreSQL + PostGIS (ACID) :** agences, agents, propriétaires, visites sans chevauchement GiST, Outbox, conversations privées.\n- **Elasticsearch :** recherche floue française, facettes dynamiques, rayon/polygone, prix au m² et Percolator.",
            actions: [
              { label: "Voir l'Architecture", to: "/architecture" },
              { label: "Supervision", to: "/supervision" },
            ],
            properties: [],
            intent: "architecture",
          };
        }

        const crit: SearchFilters = {};
        if (matchedCity) crit.city = matchedCity;
        if (matchedNb) crit.neighborhood = matchedNb;
        if (/\b(louer|location|loyer)\b/.test(n)) crit.transaction_type = "location";
        else if (/\b(acheter|achat|vente|vendre)\b/.test(n)) crit.transaction_type = "vente";
        for (const pt of ["appartement", "villa", "riad", "duplex", "studio", "bureau", "terrain"]) {
          if (n.includes(pt)) {
            crit.property_type = pt;
            break;
          }
        }
        if (/\bpiscine\b/.test(n)) crit.has_pool = true;
        const mMill = n.match(/(\d+(?:[.,]\d+)?)\s*(?:m\b|millions?)/);
        if (mMill) crit.max_price = Number(mMill[1].replace(",", ".")) * 1_000_000;

        if (/^(et\b|plutot\b|sinon\b|avec\b|moins\b|plus\b)/.test(n) && Object.keys(prevCriteria).length) {
          Object.assign(crit, { ...prevCriteria, ...crit });
        }

        const searchIntent =
          Object.keys(crit).length > 0 ||
          /\b(cherche|trouve|biens?|maison|logement|combien|disponible|annonce|propose|montre)\b/.test(n);

        if (searchIntent) {
          const { list } = ensure30kRecords();
          const hits: PropertyItem[] = [];
          let count = 0;
          for (let i = 0; i < list.length; i++) {
            if (matchesCompact(list[i], crit, [])) {
              count++;
              if (hits.length < 4) hits.push(hydrateCompact(list[i]));
            }
          }
          const qs = new URLSearchParams();
          if (crit.city) qs.set("city", crit.city);
          if (crit.neighborhood) qs.set("neighborhood", crit.neighborhood);
          if (crit.transaction_type) qs.set("transaction_type", crit.transaction_type);
          if (crit.property_type) qs.set("property_type", crit.property_type);
          if (crit.max_price) qs.set("max_price", String(crit.max_price));
          if (crit.has_pool) qs.set("has_pool", "true");
          const targetUrl = qs.toString() ? `/recherche?${qs.toString()}` : "/recherche";
          return {
            reply: `J'ai trouvé **${count.toLocaleString("fr-MA")} bien(s) disponible(s)** correspondant à votre demande.\n\nCliquez sur un bien pour voir sa localisation exacte ou demandez *« détails du 1er »*.`,
            actions: [{ label: `Voir les ${count.toLocaleString("fr-MA")} résultats`, to: targetUrl }],
            properties: hits.map((h) => ({
              id: h.id,
              title: h.title,
              city: h.city,
              neighborhood: h.neighborhood,
              address: h.address,
              price_mad: h.price_mad,
              surface_m2: h.surface_m2,
              transaction_type: h.transaction_type,
              image: h.images[0],
            })),
            intent: "property_search",
            meta: { criteria: crit },
          };
        }

        if (/^(bonjour|salut|bonsoir|hello|hi|coucou|salam|ca va)[!.\s?]*$/i.test(n)) {
          return {
            reply: `Bonjour **${user.full_name}** ! Je suis **AtlasBot**, votre conseiller virtuel privé.\n\nVotre compte compte actuellement **${state.visits.length} visite(s)**, **${state.favorites.length} favori(s)** et **${state.savedSearches.length} alerte(s)**.\nQue souhaitez-vous faire ?`,
            actions: [
              { label: "Explorer les biens", to: "/recherche" },
              { label: "Mes alertes & favoris", to: "/favoris-alertes" },
            ],
            properties: [],
            intent: "greeting",
          };
        }

        return {
          reply: `Je suis connecté à votre espace privé (**${user.full_name}**) et au catalogue AtlasImmo.\n\nEssayez par exemple :\n- *« Résume mes données »*\n- *« Compare Casablanca et Rabat »*\n- *« Villa avec piscine à Marrakech moins de 12M »*\n- *« Simule un crédit de 2M sur 20 ans »*`,
          actions: [
            { label: "Explorer les biens", to: "/recherche" },
            { label: "Prix au m²", to: "/dashboard" },
          ],
          properties: [],
          intent: "general",
        };
      };

      if (!target) {
        target = makeWelcome();
        sessions.unshift(target);
      }
      const resData = buildReply();
      const nowIso = new Date().toISOString();
      const hasUser = target.messages.some((m) => m.role === "user");
      target.messages.push(
        { id: `u-${Date.now()}`, role: "user", text: raw, createdAt: nowIso },
        {
          id: `b-${Date.now() + 1}`,
          role: "assistant",
          text: resData.reply,
          actions: resData.actions,
          properties: resData.properties,
          ...(resData.meta ? { meta: resData.meta } : {}),
          createdAt: nowIso,
        } as DemoBotMsg
      );
      if (!hasUser) {
        target.title = raw.length > 44 ? `${raw.slice(0, 44)}…` : raw;
      }
      target.updatedAt = nowIso;
      const ordered = [target, ...sessions.filter((s) => s.id !== target!.id)];
      writeUserSessions(ordered);

      return {
        conversation_id: target.id,
        title: target.title,
        updatedAt: target.updatedAt,
        ...resData,
      } as T;
    }
  }

  return {} as T;
}
