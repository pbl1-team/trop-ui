"use client";

import { MapContainer, TileLayer, Marker, Popup, GeoJSON, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import CircleMarkerIcon from "@/app/components/CircleMarkerIcon";
import { useEffect, useMemo, useState } from "react";
import L from "leaflet";

type LatLng = [number, number];

const posA: LatLng = [52.2297, 21.0322];
const posB: LatLng = [52.2397, 21.0222];

const toLngLat = ([lat, lng]: LatLng) => `${lng},${lat}`;

function FitBounds({ coords }: { coords: LatLng[] }) {
    const map = useMap();
    useEffect(() => {
        if (!coords.length) return;
        map.fitBounds(L.latLngBounds(coords as any), { padding: [24, 24] });
    }, [coords, map]);
    return null;
}

export default function MapFixed() {
    const [routeGeoJson, setRouteGeoJson] = useState<GeoJSON.GeoJSON | null>(null);
    const [routeCoords, setRouteCoords] = useState<LatLng[]>([posA, posB]);

    useEffect(() => {
        const url = `https://router.project-osrm.org/route/v1/foot/${toLngLat(posA)};${toLngLat(posB)}?overview=full&geometries=geojson`;
        fetch(url)
            .then((r) => r.json())
            .then((data) => {
                const geometry = data?.routes?.[0]?.geometry;
                if (!geometry) return;

                const feature: GeoJSON.Feature = {
                    type: "Feature",
                    properties: {},
                    geometry,
                };
                setRouteGeoJson(feature);

                const latlngs = geometry.coordinates.map(
                    ([lng, lat]: [number, number]) => [lat, lng] as LatLng
                );
                setRouteCoords(latlngs);
            })
            .catch(() => {
                setRouteGeoJson(null);
                setRouteCoords([posA, posB]);
            });
    }, []);

    const routeStyle = useMemo(
        () => ({
            weight: 5,
            opacity: 0.95,
            color: "#1e88e5", // niebieska ścieżka dla pieszej trasy (opcjonalnie)
        }),
        []
    );

    return (
        <div style={{ height: "100%", width: "100%",}}>
            <MapContainer center={posA} zoom={14} zoomControl={false} attributionControl={false} style={{ height: "100%", width: "100%" }}>
                <TileLayer
                    url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
                    attribution='&copy; OpenStreetMap & CARTO'
                />

                {routeGeoJson && <GeoJSON data={routeGeoJson} style={routeStyle as any} />}

                <Marker position={posA} icon={CircleMarkerIcon({ color: "#FF5252" })}>
                    <Popup>Start (pieszo) 🔴</Popup>
                </Marker>
                <Marker position={posB} icon={CircleMarkerIcon({ color: "#2ECC71" })}>
                    <Popup>Meta 🟢</Popup>
                </Marker>

                <FitBounds coords={routeCoords} />
            </MapContainer>
        </div>
    );
}
