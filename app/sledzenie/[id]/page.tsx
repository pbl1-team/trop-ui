"use client";

import {useEffect, useMemo, useRef, useState} from "react";
import {useParams, useRouter} from "next/navigation";
import {ApiClient} from "@/utils/api";

// ===== Typy statusów (UI) =====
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
        description: "Mamy potencjalne dopasowanie – zobacz wykryte zdjęcia poniżej.",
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

// Mapowanie statusów backendu (mock NEW/IN_PROGRESS/PUBLISHED/MATCH_FOUND) na UI
const STATUS_MAP: Record<string, StatusKey> = {
    NEW: "RECEIVED",
    IN_PROGRESS: "SEARCHING",
    PUBLISHED: "NO_MATCH_YET",
    MATCH_FOUND: "FOUND",
    FOUND: "FOUND",
    NOT_FOUND: "NOT_FOUND",
};

const toneClasses: Record<StatusMeta["tone"], string> = {
    info: "bg-blue-50 text-blue-800 ring-blue-200",
    warn: "bg-amber-50 text-amber-800 ring-amber-200",
    ok: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    muted: "bg-gray-50 text-gray-700 ring-gray-200",
    error: "bg-rose-50 text-rose-800 ring-rose-200",
};

function Pill({tone, children}: { tone: StatusMeta["tone"]; children: React.ReactNode }) {
    return (
        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm ring-1 ${toneClasses[tone]}`}>
      <span className="inline-block h-2 w-2 rounded-full bg-current opacity-70"/>
            {children}
    </span>
    );
}

function Section({title, right, children}: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
    return (
        <section className="rounded-2xl border border-black/10 bg-white/70 p-5 shadow-sm backdrop-blur-sm">
            <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
                {right}
            </div>
            {children}
        </section>
    );
}

// ====== Captured items ======
interface CaptureItem {
    id: string; // np. "202510292001295_b0f4c596.jpg"
    size: number; // bajty
    created: string; // ISO
}

// ====== Szczegóły zgłoszenia (payload) ======
interface RequestPayload {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    species: "DOG" | "CAT" | string;
    petName: string;
    breed: string;
    gender: "MALE" | "FEMALE" | string;
    petAge: number;
    photosId: number[];
    missingDateTime: string; // ISO
}

interface RequestDetails {
    id: number;
    createdAt: string;
    payload: RequestPayload;
}

function formatBytes(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    const units = ["KB", "MB", "GB"];
    let i = -1;
    let v = bytes;
    do {
        v = v / 1024;
        i++;
    } while (v >= 1024 && i < units.length - 1);
    return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}

function formatSpecies(s: string) {
    return s === "DOG" ? "Pies" : s === "CAT" ? "Kot" : s
}

function formatGender(g: string) {
    return g === "MALE" ? "Samiec" : g === "FEMALE" ? "Samica" : g
}

export default function TrackingPage() {
    const params = useParams<{ id: string }>();
    const router = useRouter();
    const id = params?.id;
    const api = useMemo(() => new ApiClient(), []);

    const [backendStatus, setBackendStatus] = useState<string | null>(null);
    const [uiStatus, setUiStatus] = useState<StatusKey | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

    const [captures, setCaptures] = useState<CaptureItem[] | null>(null);
    const [capturesError, setCapturesError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState<string | null>(null);

    const [request, setRequest] = useState<RequestDetails | null>(null);

    const pollingRef = useRef<NodeJS.Timeout | null>(null);

    const fetchStatus = async (silent = false) => {
        if (!id) return;
        if (!silent) setLoading(true);
        setError(null);
        try {
            const n = Number(id);
            if (Number.isNaN(n)) throw new Error("Nieprawidłowy numer zgłoszenia");
            const res = await api.getStatus(n);
            const raw = res.status ?? "";
            setBackendStatus(raw);
            setUiStatus(STATUS_MAP[raw] || (raw as StatusKey));
            setMessage(res.message ?? null);
            setLastUpdated(new Date());
        } catch (e: any) {
            console.error(e);
            setError(e?.message || "Błąd pobierania statusu");
        } finally {
            if (!silent) setLoading(false);
        }
    };

    // Dociągnięcie szczegółów zgłoszenia z mocka (__debug_dump)
    const fetchRequestDetails = async () => {
        try {
            const dump = await (api as any).__debug_dump?.();
            const found = dump?.requests?.find((r: any) => String(r.id) === String(id));
            if (found) setRequest(found as RequestDetails);
        } catch (e) {
            // pomijamy – sekcja szczegółów jest opcjonalna
            console.warn("Nie udało się pobrać szczegółów zgłoszenia", e);
        }
    };

    // Polling z czyszczeniem
    useEffect(() => {
        fetchStatus(false);
        fetchRequestDetails();
        if (pollingRef.current) clearInterval(pollingRef.current);
        pollingRef.current = setInterval(() => fetchStatus(true), 3000);
        return () => {
            if (pollingRef.current) clearInterval(pollingRef.current);
        };
    }, [id]);

    // Gdy status wskazuje na dopasowania – pobierz listę z /api/captured (GET)
    const fetchCaptures = async () => {
        try {
            setCapturesError(null);
            const res = await fetch("/api/captured", {method: "GET"});
            if (!res.ok) throw new Error("Nie udało się pobrać dopasowań");
            const data: CaptureItem[] = await res.json();
            data.sort((a, b) => new Date(b.created).getTime() - new Date(a.created).getTime());
            setCaptures(data);
        } catch (e: any) {
            console.error(e);
            setCapturesError(e?.message || "Błąd pobierania dopasowań");
            setCaptures(null);
        }
    };

    useEffect(() => {
        if (uiStatus === "FOUND") {
            fetchCaptures();
        } else {
            setCaptures(null);
        }
    }, [uiStatus]);

    const handleDelete = async (imageId: string) => {
        try {
            setDeleting(imageId);
            const res = await fetch(`/api/image/${encodeURIComponent(imageId)}`, {method: "DELETE"});
            if (!res.ok) throw new Error("Nie udało się usunąć zdjęcia");
            setCaptures((prev) => prev ? prev.filter((c) => c.id !== imageId) : prev);
        } catch (e: any) {
            alert(e?.message || "Błąd usuwania zdjęcia");
        } finally {
            setDeleting((prev) => (prev === imageId ? null : prev));
        }
    };

    const meta: StatusMeta = useMemo(() => {
        if (!uiStatus) return {label: "Ładowanie…", tone: "muted"};
        return STATUS_META[uiStatus as StatusKey] || {
            label: String(uiStatus),
            tone: "warn",
            description: "Status niestandardowy."
        };
    }, [uiStatus]);

    const trackingUrl = useMemo(() => {
        if (typeof window === "undefined" || !id) return "";
        return `${window.location.origin}/sledzenie/${encodeURIComponent(String(id))}`;
    }, [id]);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(trackingUrl);
        } catch {
        }
    };

    return (
        <main className="mx-auto max-w-4xl p-6 space-y-6">
            <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <button onClick={() => router.back()} className="text-sm text-gray-600 hover:text-gray-900">← Wróć
                    </button>
                    <h1 className="mt-1 text-3xl font-semibold">Śledzenie zgłoszenia</h1>
                    <p className="text-gray-600">Numer zgłoszenia: <span className="font-mono font-medium">{id}</span>
                    </p>
                </div>
                <div className="flex gap-2">
                    <button onClick={() => fetchStatus(false)}
                            className="rounded-lg border border-black/10 px-3 py-2 text-sm hover:bg-black/5">Odśwież
                        teraz
                    </button>
                    <button onClick={copy}
                            className="rounded-lg border border-black/10 px-3 py-2 text-sm hover:bg-black/5">Kopiuj link
                    </button>
                </div>
            </header>

            <Section
                title="Aktualny status"
                right={<div className="text-sm text-gray-500">Ostatnia
                    aktualizacja: {lastUpdated ? lastUpdated.toLocaleTimeString() : "—"}</div>}
            >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                        <Pill tone={meta.tone}>{meta.label}</Pill>
                        {loading && <span className="text-sm text-gray-500">Odświeżanie…</span>}
                    </div>
                </div>
                {message && <p className="mt-3 text-gray-800">{message}</p>}
                {error && (
                    <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">{error}</p>
                )}
            </Section>

            {request && (
                <Section title="Szczegóły zgłoszenia">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <p className="text-sm text-gray-500">Zgłaszający</p>
                            <p className="font-medium">{request.payload.firstName} {request.payload.lastName}</p>
                            <p className="text-sm text-gray-700">{request.payload.email}</p>
                            <p className="text-sm text-gray-700">{request.payload.phone}</p>
                        </div>
                        <div>
                            <p className="text-sm text-gray-500">Zwierzę</p>
                            <p className="font-medium">{request.payload.petName} • {formatSpecies(request.payload.species)} • {formatGender(request.payload.gender)}</p>
                            <p className="text-sm text-gray-700">Rasa: {request.payload.breed || "—"}</p>
                            <p className="text-sm text-gray-700">Wiek: {request.payload.petAge ?? "—"}</p>
                        </div>
                        <div>
                            <p className="text-sm text-gray-500">Data zaginięcia</p>
                            <p className="font-medium">{new Date(request.payload.missingDateTime).toLocaleString()}</p>
                        </div>
                        <div>
                            <p className="text-sm text-gray-500">Załączone zdjęcia</p>
                            <p className="font-medium">{request.payload.photosId?.length || 0}</p>
                        </div>
                    </div>
                    <p className="mt-2 text-xs text-gray-500">Zgłoszenie
                        utworzone: {new Date(request.createdAt).toLocaleString()}</p>
                </Section>
            )}

            <Section title="Oś czasu">
                <ol className="relative ml-3 space-y-5 border-l border-dashed border-black/10 pl-6">
                    <li className="opacity-100">
                        <div className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-emerald-500"/>
                        <p className="font-medium">Zgłoszenie utworzone</p>
                        <p className="text-sm text-gray-600">Odebraliśmy dane i przygotowujemy analizę.</p>
                    </li>
                    <li className={uiStatus === "RECEIVED" || uiStatus === "SEARCHING" ? "opacity-100" : "opacity-80"}>
                        <div className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-blue-500"/>
                        <p className="font-medium">Analiza i wyszukiwanie</p>
                        <p className="text-sm text-gray-600">Sprawdzamy zdjęcia i zgłoszenia z okolicy.</p>
                    </li>
                    <li className={uiStatus === "NO_MATCH_YET" ? "opacity-100" : "opacity-80"}>
                        <div className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-gray-400"/>
                        <p className="font-medium">Brak dopasowań (na razie)</p>
                        <p className="text-sm text-gray-600">W razie trafienia status ulegnie zmianie.</p>
                    </li>
                    <li className={uiStatus === "FOUND" ? "opacity-100" : "opacity-70"}>
                        <div className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-amber-500"/>
                        <p className="font-medium">Znaleziono dopasowanie</p>
                        <p className="text-sm text-gray-600">Zobacz wykryte zdjęcia w sekcji poniżej.</p>
                    </li>
                    <li className={uiStatus === "CLOSED" ? "opacity-100" : "opacity-60"}>
                        <div className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-emerald-600"/>
                        <p className="font-medium">Zgłoszenie zamknięte</p>
                        <p className="text-sm text-gray-600">Dziękujemy za skorzystanie z serwisu.</p>
                    </li>
                </ol>
            </Section>

            {uiStatus === "FOUND" && (
                <Section
                    title="Znalezione dopasowania"
                    right={
                        captures && (
                            <span
                                className="text-sm text-gray-500">{captures.length} {captures.length === 1 ? "zdjęcie" : "zdjęcia"}</span>
                        )
                    }
                >
                    {!captures && !capturesError && (
                        <div className="text-sm text-gray-500">Ładowanie dopasowań…</div>
                    )}
                    {capturesError && (
                        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">{capturesError}</p>
                    )}
                    {captures && captures.length === 0 && (
                        <p className="text-gray-700">Brak elementów do wyświetlenia.</p>
                    )}
                    {captures && captures.length > 0 && (
                        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                            {captures.map((c) => (
                                <li key={c.id}
                                    className="overflow-hidden rounded-xl border border-black/10 bg-white ring-1 ring-black/5">
                                    <div className="block">
                                        <div className="aspect-video overflow-hidden bg-gray-100">
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={`/api/image/${encodeURIComponent(c.id)}`}
                                                alt={c.id}
                                                className="h-full w-full object-cover"
                                                loading="lazy"
                                            />
                                        </div>
                                        <div className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                                            <span className="font-mono text-xs text-gray-700 truncate"
                                                  title={c.id}>{c.id}</span>
                                            <span className="text-gray-500">{formatBytes(c.size)}</span>
                                        </div>
                                        <div
                                            className="flex items-center justify-between gap-2 px-3 pb-3 text-xs text-gray-500">
                                            <span>{new Date(c.created).toLocaleString()}</span>
                                            <div className="flex gap-2">
                                                <a
                                                    href={`/api/image/${encodeURIComponent(c.id)}`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="rounded-md border border-black/10 px-2 py-1 text-xs hover:bg-black/5"
                                                >
                                                    Pokaż
                                                </a>
                                                <button
                                                    onClick={() => handleDelete(c.id)}
                                                    disabled={deleting === c.id}
                                                    className="rounded-md border border-rose-200 px-2 py-1 text-xs text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                                >
                                                    {deleting === c.id ? "Usuwanie…" : "Usuń"}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </Section>
            )}

            <footer className="pt-2 text-center text-xs text-gray-500">
                Ta strona odświeża status automatycznie co 3 sekundy.
            </footer>
        </main>
    )
}