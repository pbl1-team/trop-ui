"use client";

import L from "leaflet";
import { renderToString } from "react-dom/server";

interface CircleMarkerIconProps {
    color?: string;
    size?: number;
    borderColor?: string;
}

export default function CircleMarkerIcon({
                                             color = "#2E86DE",
                                             borderColor = "#fff",
                                             size = 20,
                                         }: CircleMarkerIconProps) {
    const html = renderToString(
        <div
            style={{
                width: size,
                height: size,
                borderRadius: "50%",
                backgroundColor: color,
                border: `3px solid ${borderColor}`,
                boxShadow: "0 0 4px rgba(0,0,0,0.3)",
            }}
        />
    );

    return L.divIcon({
        html,
        className: "",
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
    });
}
