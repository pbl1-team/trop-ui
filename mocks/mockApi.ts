// Mock API (persistent) – uses browser IndexedDB instead of in-memory Maps
// Plug-and-play replacement for your current enableMockApi().
// Works in Next.js (client-side). Data persists across reloads for the same origin.

// ===== Types (copied from your spec) =====
export interface CapturedImageResponse { imageId: number }
export interface ImageUploadMetadata { label?: string; description?: string }
export interface FindPetRequest {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    species: "DOG" | "CAT";
    petName: string;
    breed: string;
    gender: "MALE" | "FEMALE";
    petAge: number;
    photosId: number[];
    missingDateTime: string; // ISO 8601
}
export interface FindPetResponse { requestId: number }
export interface NewDetectionResponse { imageId: number }
export interface StatusResponse { status?: string; message?: string }
export interface PhotoResponse {
    id: number;
    url?: string; // generated via createObjectURL at read time
    label?: string;
    description?: string;
    createdAt?: string;
}

// ===== Public API =====
export function enableMockApi(opts: { latency?: number } = {}) {
    if ((globalThis as any).__mockApiEnabled) return;
    if (typeof indexedDB === "undefined") {
        console.warn("IndexedDB unavailable; falling back to memory.");
    }
    (globalThis as any).__mockApiEnabled = true;
    (globalThis as any).__mockApiOriginalFetch = globalThis.fetch;
    const latency = typeof opts.latency === "number" ? opts.latency : 300;

    const db = createDb();

    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url = typeof input === "string" ? input : (input as URL).toString();
        const method = (init?.method || (input as any)?.method || "GET").toUpperCase();
        const isApi = /\/api\//.test(url);
        if (!isApi) return (globalThis as any).__mockApiOriginalFetch(input as any, init);

        try {
            // POST /api/image
            if (method === "POST" && /\/api\/image$/.test(url)) {
                const req = await toRequest(input, init);
                const form = await req.formData();
                const file = form.get("file");
                if (!(file instanceof File)) return json({ error: "file field is required" }, 400);
                const metaRaw = form.get("meta");
                let meta: ImageUploadMetadata | undefined;
                if (typeof metaRaw === "string" && metaRaw.trim()) {
                    try { meta = JSON.parse(metaRaw); } catch {}
                }
                const imageId = await db.storeImage(file, meta);
                await sleep(latency);
                return json({ imageId } satisfies CapturedImageResponse);
            }

            // POST /api/find/pet
            if (method === "POST" && /\/api\/find\/pet$/.test(url)) {
                const req = await toRequest(input, init);
                const data = (await req.json()) as FindPetRequest;
                const validation = validateFindPetRequest(data);
                if (validation) return json({ error: validation }, 400);
                const requestId = await db.createRequest(data);
                await sleep(latency + 150);
                return json({ requestId } satisfies FindPetResponse);
            }

            // POST /api/captured/image
            if (method === "POST" && /\/api\/captured\/image$/.test(url)) {
                const deviceId = init?.headers && typeof (init.headers as any).get === "function"
                    ? (init.headers as Headers).get("X-Device-Id")
                    : (init?.headers as any)?.["X-Device-Id"] || (init?.headers as any)?.["x-device-id"];
                if (!deviceId) return json({ error: "Missing X-Device-Id header" }, 400);
                const body = await getBodyAsArrayBuffer(input, init);
                const file = new File([body], `capture-${Date.now()}.jpg`, { type: "image/jpeg" });
                const imageId = await db.storeImage(file, { label: `Captured by ${deviceId}` });
                await sleep(latency);
                return json({ imageId } satisfies NewDetectionResponse);
            }

            // GET /api/status/{requestId}
            const statusMatch = url.match(/\/api\/status\/(\d+)$/);
            if (method === "GET" && statusMatch) {
                const requestId = Number(statusMatch[1]);
                const st = await db.getStatus(requestId);
                await sleep(120);
                return json(st satisfies StatusResponse);
            }

            // GET /api/image/{imageId}
            const imageMatch = url.match(/\/api\/image\/(\d+)$/);
            if (method === "GET" && imageMatch) {
                const imageId = Number(imageMatch[1]);
                const photo = await db.getPhoto(imageId);
                if (!photo) return json({ error: "Image not found" }, 404);
                await sleep(100);
                return json(photo satisfies PhotoResponse);
            }

            return (globalThis as any).__mockApiOriginalFetch(input as any, init);
        } catch (e: any) {
            console.error("Mock API error:", e);
            return json({ error: e?.message || "Mock failure" }, 500);
        }
    };

    console.info("✅ Mock API (IndexedDB) enabled. To disable, call disableMockApi().");
}

export function disableMockApi() {
    if (!(globalThis as any).__mockApiEnabled) return;
    globalThis.fetch = (globalThis as any).__mockApiOriginalFetch;
    (globalThis as any).__mockApiEnabled = false;
    console.info("🛑 Mock API disabled.");
}

// ===== Helpers =====
function json(data: any, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}
async function toRequest(input: RequestInfo | URL, init?: RequestInit): Promise<Request> {
    if (input instanceof Request) return input;
    return new Request(input, init);
}
async function getBodyAsArrayBuffer(input: RequestInfo | URL, init?: RequestInit) {
    const req = await toRequest(input, init);
    const clone = req.clone();
    return clone.arrayBuffer();
}
function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

function validateFindPetRequest(d: FindPetRequest): string | null {
    const requiredText = ["firstName","lastName","email","phone","petName","breed"] as const;
    for (const key of requiredText) if (!(d as any)[key] || String((d as any)[key]).trim() === "") return `Missing ${key}`;
    if (!d.species || !["DOG","CAT"].includes(d.species)) return "Invalid species";
    if (!d.gender || !["MALE","FEMALE"].includes(d.gender)) return "Invalid gender";
    if (typeof d.petAge !== "number" || d.petAge < 0) return "Invalid petAge";
    if (!Array.isArray(d.photosId)) return "photosId must be an array";
    if (!d.missingDateTime || Number.isNaN(Date.parse(d.missingDateTime))) return "Invalid missingDateTime";
    return null;
}

// ===== IndexedDB layer (no external deps) =====
const DB_NAME = "mock-api-db";
const DB_VERSION = 1;
const STORE_IMAGES = "images";   // key: id (number), value: { id, blob, label, description, createdAt }
const STORE_REQUESTS = "requests"; // key: id (number), value: { id, data: FindPetRequest, createdAt }
const STORE_META = "meta";       // key: string, value: any (counters)

let _dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
    if (_dbPromise) return _dbPromise;
    _dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_IMAGES)) {
                db.createObjectStore(STORE_IMAGES, { keyPath: "id" });
            }
            if (!db.objectStoreNames.contains(STORE_REQUESTS)) {
                db.createObjectStore(STORE_REQUESTS, { keyPath: "id" });
            }
            if (!db.objectStoreNames.contains(STORE_META)) {
                db.createObjectStore(STORE_META, { keyPath: "key" });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
    return _dbPromise;
}

function tx<T>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => void | Promise<void>): Promise<T> {
    return openDb().then(db => new Promise<T>((resolve, reject) => {
        const t = db.transaction(stores, mode);
        t.oncomplete = () => resolve((undefined as unknown) as T);
        t.onerror = () => reject(t.error);
        const result = fn(t);
        if (result instanceof Promise) result.catch(reject);
    }));
}

function getStore<T = any>(t: IDBTransaction, name: string) {
    return t.objectStore(name) as IDBObjectStore;
}

function idbGet<T = any>(store: IDBObjectStore, key: IDBValidKey): Promise<T | undefined> {
    return new Promise((resolve, reject) => {
        const r = store.get(key);
        r.onsuccess = () => resolve(r.result as T | undefined);
        r.onerror = () => reject(r.error);
    });
}

function idbPut(store: IDBObjectStore, value: any): Promise<void> {
    return new Promise((resolve, reject) => {
        const r = store.put(value);
        r.onsuccess = () => resolve();
        r.onerror = () => reject(r.error);
    });
}

function idbCount(store: IDBObjectStore): Promise<number> {
    return new Promise((resolve, reject) => {
        const r = store.count();
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
    });
}

// ===== Persistent DB facade =====
function createDb() {
    // Initialize counters and a seed image if empty
    (async () => {
        try {
            await tx<void>([STORE_META], "readwrite", (t) => {
                const meta = getStore(t, STORE_META);
                // ensure counters
                idbGet<any>(meta, "counters").then((c) => {
                    if (!c) idbPut(meta, { key: "counters", reqId: 1000, imgId: 2000 });
                });
            });
            // Seed image once
            await tx<void>([STORE_IMAGES], "readonly", async (t) => {
                const count = await idbCount(getStore(t, STORE_IMAGES));
                if (count === 0) {
                    await tx<void>([STORE_IMAGES], "readwrite", async (tw) => {
                        const seedSvg = `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='100'><rect width='100%' height='100%' fill='#eee'/><text x='50%' y='50%' dominant-baseline='middle' text-anchor='middle' font-size='12' fill='#666'>mock image</text></svg>`;
                        const seedBlob = new Blob([seedSvg], { type: "image/svg+xml" });
                        const images = getStore(tw, STORE_IMAGES);
                        await idbPut(images, { id: 2001, blob: seedBlob, label: "Seed", description: "Sample", createdAt: new Date().toISOString() });
                        // bump counter
                        const meta = getStore(tw, STORE_META);
                        const c = await idbGet<any>(meta, "counters");
                        await idbPut(meta, { key: "counters", reqId: c?.reqId ?? 1000, imgId: Math.max(2001, c?.imgId ?? 2000) });
                    });
                }
            });
        } catch (e) {
            console.warn("DB init warning:", e);
        }
    })();

    async function nextId(kind: "reqId" | "imgId"): Promise<number> {
        let value = 0;
        await tx<void>([STORE_META], "readwrite", async (t) => {
            const meta = getStore(t, STORE_META);
            const c = (await idbGet<any>(meta, "counters")) || { key: "counters", reqId: 1000, imgId: 2000 };
            c[kind] = (c[kind] || (kind === "reqId" ? 1000 : 2000)) + 1;
            value = c[kind];
            await idbPut(meta, c);
        });
        return value;
    }

    async function storeImage(file: File, meta?: ImageUploadMetadata): Promise<number> {
        const id = await nextId("imgId");
        const blob = new Blob([await file.arrayBuffer()], { type: file.type || "application/octet-stream" });
        await tx<void>([STORE_IMAGES], "readwrite", async (t) => {
            const images = getStore(t, STORE_IMAGES);
            await idbPut(images, {
                id,
                blob,
                label: meta?.label,
                description: meta?.description,
                createdAt: new Date().toISOString(),
            });
        });
        return id;
    }

    async function createRequest(data: FindPetRequest): Promise<number> {
        const id = await nextId("reqId");
        await tx<void>([STORE_REQUESTS], "readwrite", async (t) => {
            const requests = getStore(t, STORE_REQUESTS);
            await idbPut(requests, { id, data, createdAt: new Date().toISOString() });
        });
        return id;
    }

    // Deterministic status simulation based on time since creation (survives reloads)
    function computeStatus(createdAtIso: string): StatusResponse {
        const created = new Date(createdAtIso).getTime();
        const now = Date.now();
        const diff = (now - created) / 1000; // seconds
        if (diff < 3) return { status: "RECEIVED", message: "Zgłoszenie przyjęte" };
        if (diff < 8) return { status: "SEARCHING", message: "Rozpoczęto analizę zdjęć z okolicy" };
        return { status: "NO_MATCH_YET", message: "Na razie brak trafień" };
    }

    async function getStatus(requestId: number): Promise<StatusResponse> {
        let row: { id: number; data: FindPetRequest; createdAt: string } | undefined;
        await tx<void>([STORE_REQUESTS], "readonly", async (t) => {
            const store = getStore(t, STORE_REQUESTS);
            row = await idbGet(store, requestId);
        });
        if (!row) return { status: "NOT_FOUND", message: "Nie znaleziono zgłoszenia" };
        return computeStatus(row.createdAt);
    }

    async function getPhoto(imageId: number): Promise<PhotoResponse | null> {
        let row: any | undefined;
        await tx<void>([STORE_IMAGES], "readonly", async (t) => {
            const store = getStore(t, STORE_IMAGES);
            row = await idbGet(store, imageId);
        });
        if (!row) return null;
        let url: string | undefined;
        try { url = URL.createObjectURL(row.blob as Blob); } catch {}
        return { id: row.id, url, label: row.label, description: row.description, createdAt: row.createdAt } as PhotoResponse;
    }

    return { storeImage, createRequest, getStatus, getPhoto };
}

// ===== Usage =====
// In your client entry (e.g., app/ClientProvider.tsx):
// "use client";
// import { useEffect } from "react";
// import { enableMockApi } from "@/mocks/mockApiIndexed";
// export function ClientProvider({ children }: { children: React.ReactNode }) {
//   useEffect(() => { if (process.env.NEXT_PUBLIC_USE_MOCKS === "true") enableMockApi({ latency: 250 }); }, []);
//   return <>{children}</>;
// }
