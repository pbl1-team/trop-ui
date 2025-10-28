"use client";

import dynamic from "next/dynamic";

type MapProps = { position: [number, number]; zoom?: number };

// Tell dynamic what props the component takes
const Map = dynamic<MapProps>(() => import("./LandingMap"), { ssr: false });

export default function MapClient(props: MapProps) {
    return <Map {...props} />;
}
