import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Check, CircleDot, Crosshair, Eraser, Eye, Layers, LocateFixed, MapPin, Pentagon, Undo2 } from "lucide-react";
import { assetUrl, formatMad, isStaticDemoMode } from "../api";
import { GeoPoint, MapClusterItem, NeighborhoodSpec, PropertyItem } from "../types";

interface Props {
  properties: PropertyItem[];
  mapPoints?: PropertyItem[];
  mapClusters?: MapClusterItem[];
  totalResults?: number;
  neighborhoods: NeighborhoodSpec[];
  selectedCity?: string;
  selectedNeighborhood?: string;
  activePolygon?: GeoPoint[];
  radiusCenter?: GeoPoint | null;
  radiusKm?: number;
  focusedProperty?: PropertyItem | null;
  heightClass?: string;
  onApplyPolygon: (pts: GeoPoint[]) => void;
  onApplyRadius: (lat: number, lon: number, radiusKm: number) => void;
  onSelectCluster?: (city: string, neighborhood: string) => void;
  onSelectCity?: (city: string) => void;
  onClearGeo: () => void;
}

const CITY_FALLBACK_COORDS: Record<string, GeoPoint> = {
  Casablanca: { lat: 33.5883, lon: -7.6114 },
  Rabat: { lat: 33.9985, lon: -6.8495 },
  Marrakech: { lat: 31.6355, lon: -8.0125 },
  Tanger: { lat: 35.776, lon: -5.8065 },
  Agadir: { lat: 30.4025, lon: -9.5915 },
  "Fès": { lat: 34.0355, lon: -4.9995 },
  "Meknès": { lat: 33.8935, lon: -5.547 },
  "Tétouan": { lat: 35.573, lon: -5.368 },
};

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function findNearestNeighborhood(
  lat: number,
  lon: number,
  neighborhoods: NeighborhoodSpec[]
): { nb: NeighborhoodSpec | null; distKm: number } {
  let best: NeighborhoodSpec | null = null;
  let minD = Infinity;
  for (const nb of neighborhoods) {
    const d = distanceKm(lat, lon, nb.center_lat, nb.center_lon);
    if (d < minD) {
      minD = d;
      best = nb;
    }
  }
  return { nb: best, distKm: minD };
}

export const SearchMap: React.FC<Props> = ({
  properties,
  mapPoints,
  mapClusters,
  totalResults,
  neighborhoods,
  selectedCity,
  selectedNeighborhood,
  activePolygon,
  radiusCenter,
  radiusKm = 5,
  focusedProperty,
  heightClass = "h-[460px] lg:h-[640px]",
  onApplyPolygon,
  onApplyRadius,
  onSelectCluster,
  onSelectCity,
  onClearGeo,
}) => {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const geoLayerRef = useRef<L.LayerGroup | null>(null);
  const lastFitKeyRef = useRef<string>("");
  const lastNbFitRef = useRef<string>("");

  const [mode, setMode] = useState<"browse" | "polygon" | "radius">("browse");
  const [draftPoints, setDraftPoints] = useState<GeoPoint[]>([]);
  const [localRadiusKm, setLocalRadiusKm] = useState<number>(radiusKm);
  const [zoomLevel, setZoomLevel] = useState<number>(6);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [showZones, setShowZones] = useState(true);
  const [forceShowPins, setForceShowPins] = useState(false);

  const hasExactPoints = Boolean(mapPoints && mapPoints.length > 0);
  const allPoints = hasExactPoints ? mapPoints! : properties;
  const usingServerClusters =
    !forceShowPins &&
    !focusedProperty &&
    Boolean(mapClusters && mapClusters.length > 0) &&
    (totalResults || 0) > (mapPoints?.length || properties.length) &&
    (totalResults || 0) > 1200;

  useEffect(() => {
    setLocalRadiusKm(radiusKm);
  }, [radiusKm]);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, {
      center: [32.9, -7.1],
      zoom: 6,
      scrollWheelZoom: true,
      wheelDebounceTime: 50,
      zoomSnap: 0.5,
      zoomDelta: 1,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);
    geoLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setZoomLevel(map.getZoom());

    const onZoom = () => setZoomLevel(map.getZoom());
    map.on("zoomend", onZoom);

    return () => {
      map.off("zoomend", onZoom);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 150);
    return () => clearTimeout(t);
  }, [heightClass, allPoints.length, mapClusters?.length]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      const pt = { lat: Number(e.latlng.lat.toFixed(6)), lon: Number(e.latlng.lng.toFixed(6)) };
      if (mode === "polygon") {
        setDraftPoints((prev) => [...prev, pt]);
      } else if (mode === "radius") {
        setGeoNotice(null);
        onApplyRadius(pt.lat, pt.lon, localRadiusKm);
      }
    };
    map.on("click", handleClick);
    return () => {
      map.off("click", handleClick);
    };
  }, [mode, localRadiusKm, onApplyRadius]);

  const handleAroundHere = () => {
    setGeoNotice(null);
    setMode("radius");
    const selectedNbObj = selectedNeighborhood
      ? neighborhoods.find((n) => n.name === selectedNeighborhood)
      : undefined;
    const selectedCityObj = selectedCity
      ? neighborhoods.find((n) => n.city === selectedCity) ||
        (CITY_FALLBACK_COORDS[selectedCity]
          ? {
              city: selectedCity,
              name: selectedCity,
              center_lat: CITY_FALLBACK_COORDS[selectedCity].lat,
              center_lon: CITY_FALLBACK_COORDS[selectedCity].lon,
            }
          : undefined)
      : undefined;

    const applyPreferredOrAsk = (reason: string) => {
      const target = selectedNbObj
        ? { lat: selectedNbObj.center_lat, lon: selectedNbObj.center_lon, label: `${selectedNbObj.name}, ${selectedNbObj.city}` }
        : selectedCityObj
          ? { lat: selectedCityObj.center_lat, lon: selectedCityObj.center_lon, label: selectedCityObj.city }
          : null;
      if (target) {
        setGeoNotice(`${reason} Rayon centré sur ${target.label}. Choisissez une autre ville ci-dessous ou cliquez sur la carte.`);
        onApplyRadius(target.lat, target.lon, localRadiusKm);
        mapRef.current?.setView([target.lat, target.lon], 13);
      } else {
        setGeoNotice(`${reason} Choisissez votre ville ci-dessous ou cliquez directement sur votre quartier sur la carte.`);
      }
    };

    if (!("geolocation" in navigator)) {
      applyPreferredOrAsk("Géolocalisation indisponible sur ce navigateur.");
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));
        const { nb, distKm } = findNearestNeighborhood(lat, lon, neighborhoods);

        if (nb && distKm <= 80) {
          setGeoNotice(
            `Position détectée près de ${nb.name}, ${nb.city} (${Math.round(pos.coords.accuracy || 0) > 1500 ? "localisation réseau/IP PC" : "GPS"} — si ce n'est pas votre ville, cliquez sur la vôtre ci-dessous ou sur la carte).`
          );
          onApplyRadius(lat, lon, localRadiusKm);
          mapRef.current?.setView([lat, lon], 13);
        } else {
          applyPreferredOrAsk("Position détectée hors des villes couvertes.");
        }
      },
      () => {
        setLocating(false);
        applyPreferredOrAsk("Autorisation GPS refusée ou indisponible.");
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 }
    );
  };

  // Focus & fly directly to a property when user clicks "Localiser" on a card
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer || !focusedProperty) return;
    const lat = focusedProperty.location?.lat ?? focusedProperty.latitude;
    const lon = focusedProperty.location?.lon ?? focusedProperty.longitude;
    if (lat === undefined || lon === undefined) return;

    map.flyTo([lat, lon], 15.5, { duration: 0.7 });
    const focusedMarker = addSingleMarker(focusedProperty, layer, true);
    if (focusedMarker) {
      setTimeout(() => focusedMarker.openPopup(), 350);
    }
    setGeoNotice(
      `Localisation exacte : ${focusedProperty.title} — ${focusedProperty.address ? `${focusedProperty.address}, ` : ""}${focusedProperty.neighborhood}, ${focusedProperty.city} (${lat.toFixed(4)}, ${lon.toFixed(4)})`
    );
  }, [focusedProperty]);

  // Render property markers or neighborhood clusters
  useEffect(() => {
    const layer = markersLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();

    if (usingServerClusters && mapClusters) {
      const boundsPts: L.LatLngExpression[] = mapClusters.map((c) => [c.lat, c.lon]);
      const clusterFitKey = `clusters:${selectedCity || ""}:${selectedNeighborhood || ""}:${mapClusters.length}:${totalResults || 0}`;
      if (
        clusterFitKey !== lastFitKeyRef.current &&
        boundsPts.length > 0 &&
        mode === "browse" &&
        !radiusCenter &&
        !focusedProperty &&
        (!activePolygon || activePolygon.length === 0)
      ) {
        lastFitKeyRef.current = clusterFitKey;
        map.fitBounds(L.latLngBounds(boundsPts), { padding: [36, 36], maxZoom: selectedCity ? 12 : 6.5 });
      }

      mapClusters.forEach((c) => {
        const size = c.count >= 1000 ? 48 : c.count >= 300 ? 42 : 36;
        const clusterIcon = L.divIcon({
          className: "atlas-cluster-wrapper",
          html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:linear-gradient(135deg,#0B1633,#1D356B);border:2.5px solid #DFB84D;color:#FEF3C7;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 22px rgba(8,17,36,0.5);cursor:pointer;">${c.count.toLocaleString("fr-MA")}</div>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });
        const marker = L.marker([c.lat, c.lon], { icon: clusterIcon });
        marker.bindTooltip(
          `<b>${c.neighborhood} (${c.city})</b><br/>${c.count.toLocaleString("fr-MA")} biens disponibles · Cliquer pour afficher tous les emplacements`,
          { direction: "top" }
        );
        marker.on("click", () => {
          map.setView([c.lat, c.lon], 14);
          if (onSelectCluster) {
            onSelectCluster(c.city, c.neighborhood);
          }
        });
        marker.addTo(layer);
      });
      return;
    }

    const validProps = allPoints.filter((p) => {
      const lat = p.location?.lat ?? p.latitude;
      const lon = p.location?.lon ?? p.longitude;
      return lat !== undefined && lon !== undefined;
    });

    const boundsPts: L.LatLngExpression[] = validProps.map((p) => [
      p.location?.lat ?? p.latitude!,
      p.location?.lon ?? p.longitude!,
    ]);

    const pointsFitKey = `points:${selectedCity || ""}:${selectedNeighborhood || ""}:${validProps.length}:${validProps[0]?.id || ""}:${forceShowPins}`;
    if (
      pointsFitKey !== lastFitKeyRef.current &&
      boundsPts.length > 0 &&
      mode === "browse" &&
      !radiusCenter &&
      !focusedProperty &&
      (!activePolygon || activePolygon.length === 0)
    ) {
      lastFitKeyRef.current = pointsFitKey;
      const bounds = L.latLngBounds(boundsPts);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    }

    const currentZoom = map.getZoom();
    const shouldCluster = !forceShowPins && !focusedProperty && currentZoom < 14 && validProps.length > 45;
    const cellSizePx = currentZoom <= 8 ? 58 : currentZoom <= 12 ? 48 : 38;

    if (shouldCluster) {
      const buckets = new Map<string, PropertyItem[]>();
      validProps.forEach((p) => {
        const lat = p.location?.lat ?? p.latitude!;
        const lon = p.location?.lon ?? p.longitude!;
        const px = map.project([lat, lon], currentZoom);
        const key = `${Math.floor(px.x / cellSizePx)}:${Math.floor(px.y / cellSizePx)}`;
        const arr = buckets.get(key) || [];
        arr.push(p);
        buckets.set(key, arr);
      });

      buckets.forEach((group) => {
        if (group.length === 1) {
          addSingleMarker(group[0], layer, false);
          return;
        }
        const avgLat = group.reduce((s, p) => s + (p.location?.lat ?? p.latitude!), 0) / group.length;
        const avgLon = group.reduce((s, p) => s + (p.location?.lon ?? p.longitude!), 0) / group.length;

        const size = group.length >= 100 ? 44 : 38;
        const clusterIcon = L.divIcon({
          className: "atlas-cluster-wrapper",
          html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:linear-gradient(135deg,#0D1B36,#1F355E);border:2.5px solid #DFB84D;color:#FAEAB8;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(8,17,36,0.45);cursor:pointer;">${group.length}</div>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });

        const clusterMarker = L.marker([avgLat, avgLon], { icon: clusterIcon });
        clusterMarker.on("click", () => {
          const groupBounds = L.latLngBounds(
            group.map((p) => [p.location?.lat ?? p.latitude!, p.location?.lon ?? p.longitude!] as [number, number])
          );
          const targetZoom = Math.min(18, Math.max(Math.ceil(map.getZoom()) + 1.5, 15));
          if (groupBounds.getNorthEast().distanceTo(groupBounds.getSouthWest()) < 160) {
            map.setView([avgLat, avgLon], targetZoom, { animate: true });
          } else {
            map.fitBounds(groupBounds, { padding: [44, 44], maxZoom: 17 });
          }
        });
        clusterMarker.bindTooltip(`${group.length} biens dans cette zone — cliquer pour zoomer`, {
          direction: "top",
        });
        clusterMarker.addTo(layer);
      });
    } else {
      validProps.forEach((p) => {
        const m = addSingleMarker(p, layer, focusedProperty?.id === p.id);
        if (focusedProperty?.id === p.id && m) {
          setTimeout(() => m.openPopup(), 250);
        }
      });
      if (focusedProperty && !validProps.some((p) => p.id === focusedProperty.id)) {
        const m = addSingleMarker(focusedProperty, layer, true);
        if (m) setTimeout(() => m.openPopup(), 250);
      }
    }
  }, [allPoints, mapClusters, usingServerClusters, mode, radiusCenter, activePolygon, zoomLevel, selectedCity, selectedNeighborhood, totalResults, onSelectCluster, forceShowPins, focusedProperty]);

  // Render neighborhood polygons (PostGIS boundaries), custom drawn polygon, and radius circle
  useEffect(() => {
    const layer = geoLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();

    const clusterCounts = new Map<string, number>();
    mapClusters?.forEach((c) => clusterCounts.set(`${c.city}:${c.neighborhood}`, c.count));

    if (showZones) {
      const visibleNbs = selectedCity
        ? neighborhoods.filter((n) => n.city === selectedCity)
        : neighborhoods;

      visibleNbs.forEach((nb) => {
        if (!nb.polygon || nb.polygon.length < 3) return;
        const isSelectedNb = selectedNeighborhood === nb.name;
        const poly = L.polygon(
          nb.polygon.map((p) => [p.lat, p.lon] as [number, number]),
          isSelectedNb
            ? { color: "#0284C7", weight: 2.8, fillColor: "#38BDF8", fillOpacity: 0.16, dashArray: "6 3" }
            : { color: "#B8860B", weight: 1.4, fillColor: "#DFB84D", fillOpacity: 0.06, dashArray: "4 4" }
        ).addTo(layer);

        const cnt = clusterCounts.get(`${nb.city}:${nb.name}`);
        poly.bindTooltip(
          `<b>Quartier ${nb.name}</b> · ${nb.city}${cnt ? `<br/>${cnt.toLocaleString("fr-MA")} biens` : ""}<br/><span style="font-size:10px;opacity:0.8">Cliquer pour filtrer & voir les emplacements</span>`,
          { sticky: true }
        );
        poly.on("click", () => {
          if (mode === "browse" && onSelectCluster) {
            onSelectCluster(nb.city, nb.name);
            map.fitBounds(poly.getBounds(), { padding: [25, 25], maxZoom: 14 });
          }
        });
      });
    }

    const nbKey = selectedNeighborhood || "";
    if (selectedNeighborhood) {
      const nb = neighborhoods.find((n) => n.name === selectedNeighborhood);
      if (nb && nb.polygon.length >= 3 && nbKey !== lastNbFitRef.current && !focusedProperty) {
        lastNbFitRef.current = nbKey;
        const b = L.latLngBounds(nb.polygon.map((p) => [p.lat, p.lon] as [number, number]));
        map.fitBounds(b, { padding: [25, 25], maxZoom: 14 });
      }
    } else {
      lastNbFitRef.current = "";
    }

    if (activePolygon && activePolygon.length >= 3) {
      L.polygon(
        activePolygon.map((p) => [p.lat, p.lon] as [number, number]),
        { color: "#C99A2E", weight: 2.5, fillColor: "#DFB84D", fillOpacity: 0.2 }
      ).addTo(layer);
    }

    if (draftPoints.length > 0) {
      draftPoints.forEach((p) => {
        L.circleMarker([p.lat, p.lon], {
          radius: 5,
          color: "#DFB84D",
          fillColor: "#0D1B36",
          fillOpacity: 1,
        }).addTo(layer);
      });
      if (draftPoints.length >= 2) {
        L.polygon(
          draftPoints.map((p) => [p.lat, p.lon] as [number, number]),
          { color: "#DFB84D", weight: 2, dashArray: "5 5", fillOpacity: 0.16 }
        ).addTo(layer);
      }
    }

    if (radiusCenter) {
      L.circle([radiusCenter.lat, radiusCenter.lon], {
        radius: localRadiusKm * 1000,
        color: "#C99A2E",
        weight: 2.5,
        fillColor: "#DFB84D",
        fillOpacity: 0.16,
      }).addTo(layer);
      L.circleMarker([radiusCenter.lat, radiusCenter.lon], {
        radius: 6,
        color: "#0D1B36",
        fillColor: "#DFB84D",
        fillOpacity: 1,
      }).addTo(layer);
      const radiusKey = `radius:${radiusCenter.lat.toFixed(4)}:${radiusCenter.lon.toFixed(4)}`;
      if (radiusKey !== lastFitKeyRef.current) {
        lastFitKeyRef.current = radiusKey;
        map.setView([radiusCenter.lat, radiusCenter.lon], localRadiusKm <= 3 ? 14 : localRadiusKm <= 8 ? 13 : 12);
      }
    }
  }, [neighborhoods, selectedCity, selectedNeighborhood, activePolygon, draftPoints, radiusCenter, localRadiusKm, showZones, mapClusters, mode, onSelectCluster, focusedProperty]);

  const mapBadgeText = focusedProperty
    ? `Bien ciblé : ${focusedProperty.neighborhood}, ${focusedProperty.city}`
    : usingServerClusters
      ? `${(totalResults || 0).toLocaleString("fr-MA")} biens répartis sur ${mapClusters?.length || 0} quartiers — cliquez sur un secteur`
      : `${allPoints.length.toLocaleString("fr-MA")} emplacements exacts affichés sur la carte`;

  const activeCityNeighborhoods = selectedCity
    ? neighborhoods.filter((n) => n.city === selectedCity)
    : [];

  return (
    <div className="rounded-2xl overflow-hidden border border-ivory-300/90 dark:border-gold-500/25 bg-ivory-50 dark:bg-navy-800 shadow-[0_14px_34px_-14px_rgba(13,27,54,0.18)] flex flex-col">
      <div className="p-3 bg-navy-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode("browse")}
            aria-label="Mode navigation carte"
            className={`px-2.5 py-1.5 rounded-lg font-medium transition cursor-pointer ${
              mode === "browse" ? "bg-gold-400 text-navy-950 font-semibold" : "bg-white/10 hover:bg-white/20"
            }`}
          >
            Navigation
          </button>
          <button
            type="button"
            onClick={handleAroundHere}
            disabled={locating}
            aria-label="Rechercher autour de ma position"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium bg-emerald-600/90 hover:bg-emerald-500 text-white transition cursor-pointer disabled:opacity-60"
          >
            <LocateFixed className="w-3.5 h-3.5" /> {locating ? "Localisation..." : "Autour d'ici"}
          </button>
          <button
            type="button"
            onClick={() => setMode("radius")}
            aria-label="Mode recherche par rayon sur carte"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium transition cursor-pointer ${
              mode === "radius" ? "bg-gold-400 text-navy-950 font-semibold" : "bg-white/10 hover:bg-white/20"
            }`}
          >
            <CircleDot className="w-3.5 h-3.5" /> Rayon
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("polygon");
              setDraftPoints([]);
            }}
            aria-label="Dessiner un polygone de recherche sur la carte"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium transition cursor-pointer ${
              mode === "polygon" ? "bg-gold-400 text-navy-950 font-semibold" : "bg-white/10 hover:bg-white/20"
            }`}
          >
            <Pentagon className="w-3.5 h-3.5" /> Polygone
          </button>
          <button
            type="button"
            onClick={() => setShowZones((z) => !z)}
            title="Afficher ou masquer les limites des quartiers (PostGIS)"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium transition cursor-pointer ${
              showZones ? "bg-sky-500/25 text-sky-200 border border-sky-400/40" : "bg-white/10 hover:bg-white/20"
            }`}
          >
            <MapPin className="w-3.5 h-3.5" /> Quartiers
          </button>
          <button
            type="button"
            onClick={() => setForceShowPins((v) => !v)}
            title="Afficher directement les emplacements exacts des biens sur la carte"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium transition cursor-pointer ${
              forceShowPins || !usingServerClusters
                ? "bg-amber-500/25 text-gold-300 border border-gold-400/40"
                : "bg-white/10 hover:bg-white/20"
            }`}
          >
            <Eye className="w-3.5 h-3.5" /> Biens exacts
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === "polygon" && draftPoints.length > 0 && (
            <button
              type="button"
              onClick={() => setDraftPoints((prev) => prev.slice(0, -1))}
              aria-label="Annuler le dernier sommet du polygone"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" /> Annuler point
            </button>
          )}
          {mode === "polygon" && draftPoints.length >= 3 && (
            <button
              type="button"
              onClick={() => {
                onApplyPolygon(draftPoints);
                setDraftPoints([]);
                setMode("browse");
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> Valider ({draftPoints.length} pts)
            </button>
          )}
          {(mode === "radius" || radiusCenter !== null) && (
            <label className="flex items-center gap-2 bg-white/10 px-2.5 py-1 rounded-lg">
              <span className="font-mono">Rayon : {localRadiusKm} km</span>
              <input
                type="range"
                min={1}
                max={25}
                value={localRadiusKm}
                aria-label="Curseur du rayon de recherche en kilomètres"
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setLocalRadiusKm(val);
                  if (radiusCenter) onApplyRadius(radiusCenter.lat, radiusCenter.lon, val);
                }}
                className="w-24 accent-gold-400 cursor-pointer"
              />
            </label>
          )}
          {(activePolygon?.length || radiusCenter || draftPoints.length > 0) && (
            <button
              type="button"
              onClick={() => {
                setDraftPoints([]);
                setGeoNotice(null);
                onClearGeo();
                setMode("browse");
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/85 hover:bg-rose-500 text-white cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" /> Effacer zone
            </button>
          )}
        </div>
      </div>

      {/* Quick City & Neighborhood Localization Bar */}
      <div className="px-3 py-2 bg-navy-950 text-white border-b border-gold-500/20 space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 text-gold-400 font-semibold mr-1">
            <Crosshair className="w-3 h-3" /> Villes :
          </span>
          <button
            type="button"
            onClick={() => {
              setGeoNotice(null);
              lastFitKeyRef.current = "";
              if (onSelectCity) onSelectCity("");
              mapRef.current?.setView([32.9, -7.1], 6);
            }}
            className={`px-2 py-0.5 rounded-md font-semibold transition cursor-pointer ${
              !selectedCity ? "bg-gold-400 text-navy-950" : "bg-white/10 hover:bg-white/20 text-slate-200"
            }`}
          >
            Tout le Maroc
          </button>
          {Object.entries(CITY_FALLBACK_COORDS).map(([cityName, coords]) => (
            <button
              key={cityName}
              type="button"
              onClick={() => {
                if (mode === "radius") {
                  setGeoNotice(`Rayon centré manuellement sur ${cityName} (${localRadiusKm} km).`);
                  onApplyRadius(coords.lat, coords.lon, localRadiusKm);
                  mapRef.current?.setView([coords.lat, coords.lon], 13);
                } else if (onSelectCity) {
                  setGeoNotice(null);
                  onSelectCity(cityName);
                  mapRef.current?.setView([coords.lat, coords.lon], 12);
                }
              }}
              className={`px-2 py-0.5 rounded-md font-semibold transition cursor-pointer ${
                selectedCity === cityName ? "bg-gold-400 text-navy-950" : "bg-white/10 hover:bg-white/20 text-slate-200"
              }`}
            >
              {cityName}
            </button>
          ))}
        </div>

        {activeCityNeighborhoods.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 text-[10px]">
            <span className="text-sky-300 font-semibold mr-1">Quartiers ({selectedCity}) :</span>
            {activeCityNeighborhoods.map((nb) => (
              <button
                key={nb.id}
                type="button"
                onClick={() => {
                  if (onSelectCluster) onSelectCluster(nb.city, nb.name);
                  mapRef.current?.setView([nb.center_lat, nb.center_lon], 14);
                }}
                className={`px-2 py-0.5 rounded-full border transition cursor-pointer ${
                  selectedNeighborhood === nb.name
                    ? "bg-sky-400 text-navy-950 border-sky-300 font-bold"
                    : "bg-white/5 hover:bg-white/15 border-white/15 text-slate-200"
                }`}
              >
                {nb.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Live Map Coverage Strip */}
      <div className="px-3 py-1.5 bg-navy-950/90 text-gold-200 text-[11px] font-medium flex flex-wrap items-center justify-between gap-2 border-b border-gold-500/20">
        <span className="inline-flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-gold-400" /> {mapBadgeText}
        </span>
        <span className="text-[10px] text-slate-400 flex items-center gap-2">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#DFB84D] inline-block" /> Vente
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#10B981] inline-block" /> Location
          </span>
        </span>
      </div>

      {(mode !== "browse" || geoNotice) && (
        <div className="px-3 py-2 bg-gold-400/15 text-navy-900 dark:text-gold-200 text-xs border-b border-gold-500/30 space-y-1.5">
          <div>
            {geoNotice
              ? geoNotice
              : mode === "polygon"
                ? `Cliquez sur la carte pour placer au moins 3 sommets (${draftPoints.length} placés), puis cliquez sur « Valider ».`
                : "Cliquez sur la carte pour placer le centre de recherche puis ajustez le curseur de rayon (1 à 25 km)."}
          </div>
        </div>
      )}

      <div ref={mapElRef} className={`w-full ${heightClass}`} aria-label="Carte interactive des biens immobiliers" />
    </div>
  );
};

function addSingleMarker(p: PropertyItem, layer: L.LayerGroup, highlighted = false): L.CircleMarker | null {
  const lat = p.location?.lat ?? p.latitude;
  const lon = p.location?.lon ?? p.longitude;
  if (lat === undefined || lon === undefined) return null;

  const marker = L.circleMarker([lat, lon], {
    radius: highlighted ? 11 : 7,
    color: highlighted ? "#FFFFFF" : "#0D1B36",
    weight: highlighted ? 3.5 : 2,
    fillColor: highlighted ? "#38BDF8" : p.transaction_type === "vente" ? "#DFB84D" : "#10B981",
    fillOpacity: 0.96,
  });

  const img = p.images?.[0] ? assetUrl(p.images[0]) : "";
  const href = isStaticDemoMode ? `#/biens/${p.id}` : `/biens/${p.id}`;
  const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
  const popupHtml = `
    <div style="min-width:230px;font-family:sans-serif">
      ${img ? `<img src="${img}" alt="${p.title}" style="width:100%;height:96px;object-fit:cover;border-radius:8px;margin-bottom:6px" />` : ""}
      <div style="font-weight:700;font-size:13px;color:#0D1B36">${p.title}</div>
      <div style="font-size:12px;color:#334155;font-weight:600;margin:2px 0">${p.neighborhood}, ${p.city}</div>
      ${p.address ? `<div style="font-size:11px;color:#64748b;margin-bottom:3px">${p.address}</div>` : ""}
      <div style="font-size:10px;color:#64748b;font-family:monospace;margin-bottom:4px">GPS : ${lat.toFixed(4)}, ${lon.toFixed(4)}</div>
      <div style="font-weight:700;color:#A87E1E;font-size:13px">${formatMad(p.price_mad, p.transaction_type)} · ${p.surface_m2} m²</div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px">
        <a href="${href}" style="font-size:12px;color:#0D1B36;font-weight:700;text-decoration:underline">Voir la fiche →</a>
        <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#0284C7;font-weight:600;text-decoration:none">Google Maps ↗</a>
      </div>
    </div>
  `;
  marker.bindPopup(popupHtml);
  marker.addTo(layer);
  return marker;
}
