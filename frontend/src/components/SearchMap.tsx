import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { CircleDot, Eraser, Pentagon, Check } from "lucide-react";
import { formatMad } from "../api";
import { GeoPoint, NeighborhoodSpec, PropertyItem } from "../types";

interface Props {
  properties: PropertyItem[];
  neighborhoods: NeighborhoodSpec[];
  selectedNeighborhood?: string;
  activePolygon?: GeoPoint[];
  radiusCenter?: GeoPoint | null;
  radiusKm?: number;
  onApplyPolygon: (pts: GeoPoint[]) => void;
  onApplyRadius: (lat: number, lon: number, radiusKm: number) => void;
  onClearGeo: () => void;
}

export const SearchMap: React.FC<Props> = ({
  properties,
  neighborhoods,
  selectedNeighborhood,
  activePolygon,
  radiusCenter,
  radiusKm = 5,
  onApplyPolygon,
  onApplyRadius,
  onClearGeo,
}) => {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const geoLayerRef = useRef<L.LayerGroup | null>(null);

  const [mode, setMode] = useState<"browse" | "polygon" | "radius">("browse");
  const [draftPoints, setDraftPoints] = useState<GeoPoint[]>([]);
  const [localRadiusKm, setLocalRadiusKm] = useState<number>(radiusKm);

  useEffect(() => {
    setLocalRadiusKm(radiusKm);
  }, [radiusKm]);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, {
      center: [33.58, -7.63],
      zoom: 6,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    geoLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Map click handler based on mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      const pt = { lat: Number(e.latlng.lat.toFixed(6)), lon: Number(e.latlng.lng.toFixed(6)) };
      if (mode === "polygon") {
        setDraftPoints((prev) => [...prev, pt]);
      } else if (mode === "radius") {
        onApplyRadius(pt.lat, pt.lon, localRadiusKm);
      }
    };
    map.on("click", handleClick);
    return () => {
      map.off("click", handleClick);
    };
  }, [mode, localRadiusKm, onApplyRadius]);

  // Render property markers
  useEffect(() => {
    const layer = markersLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();

    const boundsPts: L.LatLngExpression[] = [];
    properties.forEach((p) => {
      const lat = p.location?.lat ?? p.latitude;
      const lon = p.location?.lon ?? p.longitude;
      if (lat === undefined || lon === undefined) return;
      boundsPts.push([lat, lon]);

      const marker = L.circleMarker([lat, lon], {
        radius: 7,
        color: "#0B132B",
        weight: 2,
        fillColor: p.transaction_type === "vente" ? "#D4AF37" : "#10B981",
        fillOpacity: 0.92,
      });

      const img = p.images?.[0] || "";
      const popupHtml = `
        <div style="min-width:210px;font-family:sans-serif">
          ${img ? `<img src="${img}" style="width:100%;height:90px;object-fit:cover;border-radius:8px;margin-bottom:6px" />` : ""}
          <div style="font-weight:700;font-size:13px;color:#0B132B">${p.title}</div>
          <div style="font-size:12px;color:#475569;margin:2px 0">${p.neighborhood}, ${p.city}</div>
          <div style="font-weight:700;color:#B8962E;font-size:13px">${formatMad(p.price_mad, p.transaction_type)} · ${p.surface_m2} m²</div>
          <a href="/biens/${p.id}" style="display:inline-block;margin-top:6px;font-size:12px;color:#0B132B;font-weight:600;text-decoration:underline">Voir la fiche →</a>
        </div>
      `;
      marker.bindPopup(popupHtml);
      marker.addTo(layer);
    });

    if (boundsPts.length > 0 && mode === "browse" && !radiusCenter && (!activePolygon || activePolygon.length === 0)) {
      const bounds = L.latLngBounds(boundsPts);
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 13 });
    }
  }, [properties, mode, radiusCenter, activePolygon]);

  // Render polygons / radius overlays
  useEffect(() => {
    const layer = geoLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();

    if (selectedNeighborhood) {
      const nb = neighborhoods.find((n) => n.name === selectedNeighborhood);
      if (nb && nb.polygon.length >= 3) {
        const poly = L.polygon(
          nb.polygon.map((p) => [p.lat, p.lon] as [number, number]),
          { color: "#38BDF8", weight: 2, fillOpacity: 0.12, dashArray: "6 4" }
        ).addTo(layer);
        map.fitBounds(poly.getBounds(), { padding: [25, 25], maxZoom: 14 });
      }
    }

    if (activePolygon && activePolygon.length >= 3) {
      L.polygon(
        activePolygon.map((p) => [p.lat, p.lon] as [number, number]),
        { color: "#D4AF37", weight: 2.5, fillColor: "#D4AF37", fillOpacity: 0.18 }
      ).addTo(layer);
    }

    if (draftPoints.length > 0) {
      draftPoints.forEach((p) => {
        L.circleMarker([p.lat, p.lon], {
          radius: 5,
          color: "#D4AF37",
          fillColor: "#0B132B",
          fillOpacity: 1,
        }).addTo(layer);
      });
      if (draftPoints.length >= 2) {
        L.polygon(
          draftPoints.map((p) => [p.lat, p.lon] as [number, number]),
          { color: "#D4AF37", weight: 2, dashArray: "5 5", fillOpacity: 0.15 }
        ).addTo(layer);
      }
    }

    if (radiusCenter) {
      L.circle([radiusCenter.lat, radiusCenter.lon], {
        radius: localRadiusKm * 1000,
        color: "#D4AF37",
        weight: 2,
        fillColor: "#D4AF37",
        fillOpacity: 0.15,
      }).addTo(layer);
      L.circleMarker([radiusCenter.lat, radiusCenter.lon], {
        radius: 6,
        color: "#0B132B",
        fillColor: "#D4AF37",
        fillOpacity: 1,
      }).addTo(layer);
    }
  }, [neighborhoods, selectedNeighborhood, activePolygon, draftPoints, radiusCenter, localRadiusKm]);

  return (
    <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-800 shadow-sm flex flex-col">
      <div className="p-3 bg-navy-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode("browse")}
            className={`px-2.5 py-1.5 rounded-lg font-medium transition ${
              mode === "browse" ? "bg-gold-500 text-navy-950" : "bg-white/10 hover:bg-white/20"
            }`}
          >
            Navigation
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("polygon");
              setDraftPoints([]);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium transition ${
              mode === "polygon" ? "bg-gold-500 text-navy-950" : "bg-white/10 hover:bg-white/20"
            }`}
          >
            <Pentagon className="w-3.5 h-3.5" /> Dessiner polygone
          </button>
          <button
            type="button"
            onClick={() => setMode("radius")}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium transition ${
              mode === "radius" ? "bg-gold-500 text-navy-950" : "bg-white/10 hover:bg-white/20"
            }`}
          >
            <CircleDot className="w-3.5 h-3.5" /> Recherche par rayon
          </button>
        </div>

        <div className="flex items-center gap-2">
          {mode === "polygon" && draftPoints.length >= 3 && (
            <button
              type="button"
              onClick={() => {
                onApplyPolygon(draftPoints);
                setDraftPoints([]);
                setMode("browse");
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-semibold"
            >
              <Check className="w-3.5 h-3.5" /> Valider ({draftPoints.length} pts)
            </button>
          )}
          {mode === "radius" && (
            <label className="flex items-center gap-2">
              <span>Rayon : {localRadiusKm} km</span>
              <input
                type="range"
                min={1}
                max={25}
                value={localRadiusKm}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setLocalRadiusKm(val);
                  if (radiusCenter) onApplyRadius(radiusCenter.lat, radiusCenter.lon, val);
                }}
                className="w-24 accent-gold-500"
              />
            </label>
          )}
          {(activePolygon?.length || radiusCenter || draftPoints.length > 0) && (
            <button
              type="button"
              onClick={() => {
                setDraftPoints([]);
                onClearGeo();
                setMode("browse");
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/80 hover:bg-rose-500 text-white"
            >
              <Eraser className="w-3.5 h-3.5" /> Effacer zone
            </button>
          )}
        </div>
      </div>

      {mode !== "browse" && (
        <div className="px-3 py-1.5 bg-gold-500/15 text-amber-900 dark:text-gold-300 text-xs border-b border-gold-500/30">
          {mode === "polygon"
            ? `Cliquez sur la carte pour placer au moins 3 sommets (${draftPoints.length} placés), puis cliquez sur « Valider ».`
            : "Cliquez sur un point de la carte pour lancer une recherche Elasticsearch geo_distance autour de ce point."}
        </div>
      )}

      <div ref={mapElRef} className="w-full h-[460px] lg:h-[600px]" />
    </div>
  );
};
