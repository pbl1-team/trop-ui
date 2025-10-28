// === Typy danych ===

// Odpowiedź na upload zdjęcia (POST /api/image)
export interface CapturedImageResponse {
    imageId: number;
}

// Dane metadanych przesyłanych z obrazem
export interface ImageUploadMetadata {
    label?: string;
    description?: string;
}

// Request do zgłoszenia zaginięcia (POST /api/find/pet)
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

// Odpowiedź na zgłoszenie zaginięcia (POST /api/find/pet)
export interface FindPetResponse {
    requestId: number;
}

// Odpowiedź na upload zdjęcia z urządzenia (POST /api/captured/image)
export interface NewDetectionResponse {
    imageId: number;
}

// Odpowiedź na pobranie statusu (GET /api/status/{requestId})
export interface StatusResponse {
    status?: string;
    message?: string;
    // Możesz dopisać pola po poznaniu pełnego formatu odpowiedzi
}

// Odpowiedź na pobranie zdjęcia (GET /api/image/{imageId})
export interface PhotoResponse {
    id: number;
    url?: string;
    label?: string;
    description?: string;
    createdAt?: string;
    // Dopasuj do tego, co backend faktycznie zwraca
}

// === Klient API ===

export class ApiClient {
    private baseUrl = process.env.NEXT_PUBLIC_API_URL as string;

    /**
     * Upload zwykłego zdjęcia z metadanymi.
     * POST /api/image
     */
    async uploadImage(image: File, meta?: ImageUploadMetadata): Promise<CapturedImageResponse> {
        const form = new FormData();
        form.append("file", image);
        if (meta) {
            form.append("meta", JSON.stringify(meta));
        }

        const response = await fetch(`${this.baseUrl}/api/image`, {
            method: "POST",
            body: form,
        });

        if (!response.ok) {
            throw new Error("Failed to upload image");
        }

        return (await response.json()) as CapturedImageResponse;
    }

    /**
     * Zgłoszenie zaginięcia zwierzaka.
     * POST /api/find/pet
     */
    async reportMissing(data: FindPetRequest): Promise<FindPetResponse> {
        const response = await fetch(`${this.baseUrl}/api/find/pet`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(data),
        });

        if (!response.ok) {
            throw new Error("Failed to report missing pet");
        }

        return (await response.json()) as FindPetResponse;
    }

    /**
     * Upload zdjęcia z urządzenia (np. z kamery monitoringu).
     * POST /api/captured/image
     */
    async uploadCapturedImage(
        imageData: ArrayBuffer,
        deviceId: string
    ): Promise<NewDetectionResponse> {
        const response = await fetch(`${this.baseUrl}/api/captured/image`, {
            method: "POST",
            headers: {
                "Content-Type": "image/jpeg",
                "X-Device-Id": deviceId,
            },
            body: imageData,
        });

        if (!response.ok) {
            throw new Error("Failed to upload captured image");
        }

        return (await response.json()) as NewDetectionResponse;
    }

    /**
     * Pobranie statusu zgłoszenia.
     * GET /api/status/{requestId}
     */
    async getStatus(requestId: number): Promise<StatusResponse> {
        const response = await fetch(`${this.baseUrl}/api/status/${requestId}`, {
            method: "GET",
        });

        if (!response.ok) {
            throw new Error("Failed to get status");
        }

        return (await response.json()) as StatusResponse;
    }

    /**
     * Pobranie zdjęcia po ID.
     * GET /api/image/{imageId}
     */
    async getPhoto(imageId: number): Promise<PhotoResponse> {
        const response = await fetch(`${this.baseUrl}/api/image/${imageId}`, {
            method: "GET",
        });

        if (!response.ok) {
            throw new Error("Failed to get image");
        }

        return (await response.json()) as PhotoResponse;
    }
}
