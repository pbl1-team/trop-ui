// app/sledzenie/[id]/page.tsx
// Strona śledzenia statusu zgłoszenia (App Router, klientowo – współpracuje z mockiem fetch)

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ApiClient } from "@/utils/api";

// Minimalne style w Tailwind + semantyczny layout

type StatusKey =
    | "RECEIVED"
    | "SEARCHING"
    | "NO_MATCH_YET"
    | "FOUND"
    | "CLOSED"
    | "NOT_FOUND"
    | string; // fallback dla nieznanych

interface StatusMeta {
    label: string;
    tone: "info" | "warn" | "ok" | "muted" | "error";
    description?: string;
}

const STATUS_META: Record<string, StatusMeta> = {
    RECEIVED: {
        label: "Zgłoszenie przyjęte",
        tone: "info",
        description: "Twoje zgłoszenie zostało zarejestrowane i oczekuje na analizę.",
    },
    SEARCHING: {
        label: "Trwa wyszukiwanie",
        tone: "info",
        description: "Analizujemy zgłoszenie oraz zdjęcia z okolicy.",
    },
    NO_MATCH_YET: {
        label: "Na razie brak trafień",
        tone: "muted",
        description: "Nie znaleziono jeszcze dopasowań – monitorujemy dalej.",
    },
    FOUND: {
        label: "Znaleziono dopasowanie",
        tone: "ok",
        description: "Mamy potencjalne dopasowanie – skontaktujemy się z Tobą.",
    },
    CLOSED: {
        label: "Zgłoszenie zamknięte",
        tone: "muted",
        description: "Zgłoszenie zostało zakończone.",
    },
    NOT_FOUND: {
        label: "Zgłoszenie nie istnieje",
        tone: "error",
        description: "Nie znaleziono zgłoszenia o podanym numerze.",
    },
};

const toneClasses: Record<StatusMeta["tone"], string> = {
    info: "bg-blue-50 text-blue-800 ring-blue-200",
    warn: "bg-amber-50 text-amber-800 ring-amber-200",
    ok: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    muted: "bg-gray-50 text-gray-700 ring-gray-200",
    error: "bg-rose-50 text-rose-800 ring-rose-200",
};

function Pill({ tone, children }: { tone: StatusMeta["tone"]; children: React.ReactNode }) {
    return (
        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm ring-1 ${toneClasses[tone]}`}>
      <span className="inline-block h-2 w-2 rounded-full bg-current opacity-70" />
            {children}
    </span>
    );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section className="rounded-2xl border border-black/10 bg-white/70 p-5 shadow-sm backdrop-blur-sm">
            <h2 className="mb-3 text-lg font-semibold text-gray-900">{title}</h2>
            {children}
        </section>
    );
}

export default function TrackingPage() {
    const params = useParams<{ id: string }>();
    const router = useRouter();
    const id = params?.id;
    const api = useMemo(() => new ApiClient(), []);

    const [status, setStatus] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
    const pollRef = useRef<NodeJS.Timer | null>(null);

    const fetchStatus = async (silent = false) => {
        if (!id) return;
        if (!silent) setLoading(true);
        setError(null);
        try {
            const n = Number(id);
            if (Number.isNaN(n)) throw new Error("Nieprawidłowy numer zgłoszenia");
            const res = await api.getStatus(n);
            setStatus(res.status ?? "");
            setMessage(res.message ?? null);
            setLastUpdated(new Date());
        } catch (e: any) {
            console.error(e);
            setError(e?.message || "Błąd pobierania statusu");
        } finally {
            if (!silent) setLoading(false);
        }
    };

    useEffect(() => {
        fetchStatus(false);
        // Prosty polling co 3 sekundy
        pollRef.current = setInterval(() => fetchStatus(true), 3000);
        return () => { if (pollRef.current) clearInterval(pollRef.current); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    const meta: StatusMeta = useMemo(() => {
        if (!status) return { label: "Ładowanie…", tone: "muted" };
        return STATUS_META[status as StatusKey] || { label: status, tone: "warn", description: "Status niestandardowy." };
    }, [status]);

    const trackingUrl = useMemo(() => {
        if (typeof window === "undefined" || !id) return "";
        return `${window.location.origin}/sledzenie/${encodeURIComponent(String(id))}`;
    }, [id]);

    const copy = async () => {
        try { await navigator.clipboard.writeText(trackingUrl); } catch {}
    };

    return (
        <main className="mx-auto max-w-3xl p-6 space-y-6">
            <header className="flex flex-col items-start gap-2">
                <button
                    onClick={() => router.back()}
                    className="text-sm text-gray-600 hover:text-gray-900"
                >
                    ← Wróć
                </button>
                <h1 className="text-3xl font-semibold">Śledzenie zgłoszenia</h1>
                <p className="text-gray-600">Numer zgłoszenia: <span className="font-mono font-medium">{id}</span></p>
            </header>

            <Section title="Aktualny status">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                        <Pill tone={meta.tone}>{meta.label}</Pill>
                        {loading && <span className="text-sm text-gray-500">Odświeżanie…</span>}
                    </div>
                    <div className="text-sm text-gray-500">Ostatnia aktualizacja: {lastUpdated ? lastUpdated.toLocaleTimeString() : "—"}</div>
                </div>
                {message && <p className="mt-3 text-gray-800">{message}</p>}
                {error && (
                    <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
                        {error}
                    </p>
                )}
                <div className="mt-4 flex gap-2">
                    <button
                        onClick={() => fetchStatus(false)}
                        className="rounded-lg border border-black/10 px-3 py-2 text-sm hover:bg-black/5"
                    >
                        Odśwież teraz
                    </button>
                    <button
                        onClick={copy}
                        className="rounded-lg border border-black/10 px-3 py-2 text-sm hover:bg-black/5"
                    >
                        Kopiuj link do śledzenia
                    </button>
                </div>
            </Section>

            <Section title="Oś czasu">
                <ol className="relative ml-3 space-y-5 border-l border-dashed border-black/10 pl-6">
                    <li>
                        <div className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-emerald-500" />
                        <p className="font-medium">Zgłoszenie utworzone</p>
                        <p className="text-sm text-gray-600">Odebraliśmy dane i przygotowujemy analizę.</p>
                    </li>
                    <li className={status === "RECEIVED" ? "opacity-100" : "opacity-80"}>
                        <div className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-blue-500" />
                        <p className="font-medium">Analiza i wyszukiwanie</p>
                        <p className="text-sm text-gray-600">Sprawdzamy zdjęcia i zgłoszenia z okolicy.</p>
                    </li>
                    <li className={status === "NO_MATCH_YET" ? "opacity-100" : "opacity-80"}>
                        <div className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-gray-400" />
                        <p className="font-medium">Brak dopasowań (na razie)</p>
                        <p className="text-sm text-gray-600">W razie trafienia status ulegnie zmianie.</p>
                    </li>
                    <li className={status === "FOUND" ? "opacity-100" : "opacity-60"}>
                        <div className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-amber-500" />
                        <p className="font-medium">Znaleziono dopasowanie</p>
                        <p className="text-sm text-gray-600">Może być wymagane potwierdzenie właściciela.</p>
                    </li>
                    <li className={status === "CLOSED" ? "opacity-100" : "opacity-60"}>
                        <div className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-emerald-600" />
                        <p className="font-medium">Zgłoszenie zamknięte</p>
                        <p className="text-sm text-gray-600">Dziękujemy za skorzystanie z serwisu.</p>
                    </li>
                </ol>
            </Section>

            <footer className="pt-2 text-center text-xs text-gray-500">
                Ta strona odświeża status automatycznie co 3 sekundy.
            </footer>
        </main>
    );
}
