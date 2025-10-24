"use client";

import dynamic from "next/dynamic";

// UWAGA: to jest już Client Component, więc { ssr:false } jest dozwolone tutaj
const Map = dynamic(() => import("./LandingMap"), {ssr: false});

type Props = { position: [number, number]; zoom?: number };

export default function MapClient(props: Props) {
    return <Map {...props} />;
}