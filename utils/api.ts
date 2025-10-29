// Frontend-only mock ApiClient — zero fetch, dane w localStorage
// Użycie: zamień import klienta na ten plik w trybie dev/test.
// API i typy są kompatybilne z oryginalnymi metodami.

// === Typy danych ===
export interface CapturedImageResponse { imageId: number }
export interface ImageUploadMetadata { label?: string; description?: string }
export interface FindPetRequest {
    firstName: string
    lastName: string
    email: string
    phone: string
    species: "DOG" | "CAT"
    petName: string
    breed: string
    gender: "MALE" | "FEMALE"
    petAge: number
    photosId: number[]
    missingDateTime: string // ISO 8601
}
export interface FindPetResponse { requestId: number }
export interface NewDetectionResponse { imageId: number }
export interface StatusResponse {
    status?: string
    message?: string
    // możesz dodać pola jak potrzeba
}
export interface PhotoResponse {
    id: number
    url?: string
    label?: string
    description?: string
    createdAt?: string
}

// === Prosty "DB" w localStorage ===
// Struktura danych: jeden wpis z metadanymi, osobno dane obrazów jako dataURL.

type DBShape = {
    seq: { image: number; request: number }
    images: Record<
        number,
        {
            id: number
            dataUrl: string // base64 data URL
            label?: string
            description?: string
            createdAt: string // ISO
        }
    >
    requests: Record<
        number,
        {
            id: number
            payload: FindPetRequest
            createdAt: string
            statusHistory: Array<{ at: string; status: string; message?: string }>
        }
    >
}

const LS_KEY = "mockApiDb.v1"

function readDB(): DBShape {
    try {
        const raw = localStorage.getItem(LS_KEY)
        if (raw) return JSON.parse(raw) as DBShape
    } catch {}
    const fresh: DBShape = { seq: { image: 1, request: 1 }, images: {}, requests: {} }
    localStorage.setItem(LS_KEY, JSON.stringify(fresh))
    return fresh
}

function writeDB(db: DBShape) {
    localStorage.setItem(LS_KEY, JSON.stringify(db))
}

function nextId(db: DBShape, kind: keyof DBShape["seq"]): number {
    const id = db.seq[kind]
    db.seq[kind] += 1
    return id
}

// util: File/ArrayBuffer -> dataURL
async function blobToDataURL(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = reject
        reader.readAsDataURL(blob)
    })
}

async function arrayBufferToDataURL(buffer: ArrayBuffer, mime = "image/jpeg"): Promise<string> {
    const blob = new Blob([buffer], { type: mime })
    return blobToDataURL(blob)
}

// Sztuczne opóźnienie dla realizmu
function delay(ms = 250): Promise<void> { return new Promise(r => setTimeout(r, ms)) }

// Prosta ewolucja statusu (demo): NEW -> IN_PROGRESS -> PUBLISHED -> MATCH_FOUND
function computeStatus(history: DBShape["requests"][number]["statusHistory"]): StatusResponse {
    const last = history[history.length - 1]
    return { status: last?.status, message: last?.message }
}

function maybeAdvanceStatus(req: DBShape["requests"][number]) {
    const last = req.statusHistory[req.statusHistory.length - 1]
    const lastAt = new Date(last.at).getTime()
    const now = Date.now()
    // awans co 10 sekund w mocku
    if (now - lastAt < 10_000) return
    if (last.status === "NEW") {
        req.statusHistory.push({ at: new Date().toISOString(), status: "IN_PROGRESS", message: "Zgłoszenie przyjęte i analizowane." })
    } else if (last.status === "IN_PROGRESS") {
        req.statusHistory.push({ at: new Date().toISOString(), status: "PUBLISHED", message: "Ogłoszenie opublikowane." })
    } else if (last.status === "PUBLISHED") {
        req.statusHistory.push({ at: new Date().toISOString(), status: "MATCH_FOUND", message: "Znaleziono potencjalne dopasowanie zwierzaka!" })
    }
}

// === Klient API (mock) ===
export class ApiClient {
    // baseUrl nieużywany w mocku – zostawiamy dla kompatybilności
    private baseUrl = typeof process !== "undefined" ? (process.env?.NEXT_PUBLIC_API_URL as string) : ""

    /** Upload zwykłego zdjęcia z metadanymi. (POST /api/image) */
    async uploadImage(image: File, meta?: ImageUploadMetadata): Promise<CapturedImageResponse> {
        const db = readDB()
        const imageId = nextId(db, "image")
        const dataUrl = await blobToDataURL(image)
        db.images[imageId] = {
            id: imageId,
            dataUrl,
            label: meta?.label,
            description: meta?.description,
            createdAt: new Date().toISOString(),
        }
        writeDB(db)
        await delay()
        return { imageId }
    }

    /** Zgłoszenie zaginięcia zwierzaka. (POST /api/find/pet) */
    async reportMissing(data: FindPetRequest): Promise<FindPetResponse> {
        const db = readDB()
        const requestId = nextId(db, "request")
        const createdAt = new Date().toISOString()
        db.requests[requestId] = {
            id: requestId,
            payload: { ...data },
            createdAt,
            statusHistory: [
                { at: createdAt, status: "NEW", message: "Zgłoszenie utworzone." },
            ],
        }
        writeDB(db)
        await delay()
        return { requestId }
    }

    /** Upload zdjęcia z urządzenia (np. kamera). (POST /api/captured/image) */
    async uploadCapturedImage(imageData: ArrayBuffer, _deviceId: string): Promise<NewDetectionResponse> {
        const db = readDB()
        const imageId = nextId(db, "image")
        const dataUrl = await arrayBufferToDataURL(imageData, "image/jpeg")
        db.images[imageId] = {
            id: imageId,
            dataUrl,
            createdAt: new Date().toISOString(),
        }
        writeDB(db)
        await delay()
        return { imageId }
    }

    /** Pobranie statusu zgłoszenia. (GET /api/status/{requestId}) */
    async getStatus(requestId: number): Promise<StatusResponse> {
        const db = readDB()
        const req = db.requests[requestId]
        await delay(150)
        if (!req) return { status: "NOT_FOUND", message: "Nie znaleziono zgłoszenia." }
        // lekko zasymuluj progres
        maybeAdvanceStatus(req)
        writeDB(db)
        return computeStatus(req.statusHistory)
    }

    /** Pobranie zdjęcia po ID. (GET /api/image/{imageId}) */
    async getPhoto(imageId: number): Promise<PhotoResponse> {
        const db = readDB()
        const img = db.images[imageId]
        await delay(100)
        if (!img) return { id: imageId, url: undefined }
        // w mocku zwracamy dataURL jako url
        return {
            id: img.id,
            url: img.dataUrl,
            label: img.label,
            description: img.description,
            createdAt: img.createdAt,
        }
    }

    /** Dodatkowy helper (nie w API): lista zdjęć i zgłoszeń do podglądu w UI. */
    async __debug_dump() {
        const db = readDB()
        await delay(50)
        return {
            images: Object.values(db.images),
            requests: Object.values(db.requests).map(r => ({
                id: r.id,
                createdAt: r.createdAt,
                lastStatus: r.statusHistory[r.statusHistory.length - 1],
                payload: r.payload,
            })),
        }
    }
}

// Opcjonalny fabryczny przełącznik klienta
export function createApiClient() { return new ApiClient() }