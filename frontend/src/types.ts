export interface ObservabilityInfo {
  engine: string;
  duration_ms: number;
  es_took_ms?: number;
  index?: string;
  query?: string;
  query_dsl?: Record<string, unknown>;
}

export interface User {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  role: "client" | "agent" | "admin";
  agent_id?: string | null;
  agency_id?: string | null;
}

export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface PropertyItem {
  id: string;
  reference_code: string;
  title: string;
  description: string;
  transaction_type: "vente" | "location";
  property_type: string;
  status: string;
  price_mad: number;
  surface_m2: number;
  price_per_m2: number;
  rooms: number;
  bedrooms: number;
  bathrooms: number;
  floor?: number | null;
  has_elevator: boolean;
  has_parking: boolean;
  has_garden: boolean;
  has_pool: boolean;
  city: string;
  neighborhood_id: string;
  neighborhood: string;
  address: string;
  latitude?: number;
  longitude?: number;
  location: GeoPoint;
  images: string[];
  agency_name?: string;
  agent_name?: string;
  agency?: { id: string; name: string; city: string; phone: string; email: string } | null;
  agent?: { id: string; full_name: string; email: string; phone: string; license_number: string } | null;
  owner?: { id: string; full_name: string; owner_type: string } | null;
  published_at?: string;
  distance_km?: number;
}

export interface FacetBucket {
  key: string;
  count: number;
}

export interface MapClusterItem {
  neighborhood: string;
  city: string;
  count: number;
  lat: number;
  lon: number;
  avg_price_mad: number;
}

export interface SearchResponse {
  total: number;
  page: number;
  page_size: number;
  items: PropertyItem[];
  map_points?: PropertyItem[];
  map_clusters?: MapClusterItem[];
  facets: {
    cities: FacetBucket[];
    neighborhoods: FacetBucket[];
    transaction_types: FacetBucket[];
    property_types: FacetBucket[];
    rooms: FacetBucket[];
    price_ranges: FacetBucket[];
    avg_price_per_m2: Record<string, number>;
  };
  observability: ObservabilityInfo;
}

export interface NeighborhoodSpec {
  id: string;
  city: string;
  name: string;
  center_lat: number;
  center_lon: number;
  polygon: GeoPoint[];
}

export interface SearchFilters {
  q?: string;
  city?: string;
  neighborhood?: string;
  transaction_type?: string;
  property_type?: string;
  min_price?: number;
  max_price?: number;
  min_surface?: number;
  max_surface?: number;
  min_rooms?: number;
  has_elevator?: boolean;
  has_parking?: boolean;
  has_garden?: boolean;
  has_pool?: boolean;
  center_lat?: number;
  center_lon?: number;
  radius_km?: number;
  polygon?: GeoPoint[];
  sort_by?: string;
  page?: number;
  page_size?: number;
}
