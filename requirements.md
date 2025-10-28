# 📡 TROP API – Wymagane Endpointy (Backend)

## 🐾 For ESP Side

### `POST /captured/image`
**Opis:**  
Endpoint do wysyłania zdjęcia z ESP po wykryciu zwierzaka.

**Body:**  
- Typ: `image/jpeg` lub `image/png`  
- Zawartość: surowe dane binarne obrazu  

**Headers (zalecane):**  
- `Content-Type: image/jpeg` lub `image/png`  
- `X-Device-Id: <esp_id>`  
- `X-API-Key: <device_key>` *(opcjonalne, jeśli dodamy autoryzację)*  

**Response:**  
```json
{
  "imageId": "string"
}
````

---

## 🖼️ For Client Side

### `POST /image`

**Opis:**
Endpoint do uploadu zdjęcia z aplikacji (frontend / panel użytkownika).

**Body:**

* Typ: `multipart/form-data`
* Pola:

  * `file`: obraz (`.jpg`, `.png`, `.webp`)
  * *(opcjonalnie)* `label`, `description`, itp.

**Response:**

```json
{
  "imageId": "string"
}
```

---

### `GET /image/{imageId}`

**Opis:**
Pobiera przesłane zdjęcie po jego identyfikatorze.

**Response:**

* Typ: `image/jpeg` lub `image/png`
* Body: obraz

---

### `POST /find/pet`

**Opis:**
Zgłoszenie zaginięcia zwierzaka przez użytkownika.

**Body (JSON):**

```json
{
  "name": "string",
  "lostDescription": "string",
  "images": ["imageId1", "imageId2"]
}
```

**Response:**

```json
{
  "requestId": "string"
}
```

---

### `GET /status/{requestId}`

**Opis:**
Sprawdza status zgłoszenia i ewentualne dopasowania ze zdjęciami z ESP.

**Response (JSON):**

```json
{
  "name": "string",
  "lostDescription": "string",
  "uploadedImages": ["imageId1", "imageId2"],
  "potentialFound": [
    {
      "date": "ISO8601 string",
      "similarity": 0.87,
      "imageId": "esp_uploaded_imageId"
    }
  ]
}
```

---

## 🔐 Autoryzacja (opcjonalnie)

Jeśli starczy czasu, można dodać:

* **JWT (JSON Web Token)** – do autoryzacji użytkowników i urządzeń.
* Nagłówki:

  * `Authorization: Bearer <token>`
  * `X-API-Key` – dla urządzeń ESP

---

## 📋 Podsumowanie Endpointów

| Metoda | Endpoint              | Opis                             |
| :----- | :-------------------- | :------------------------------- |
| `POST` | `/captured/image`     | Upload zdjęcia z ESP             |
| `POST` | `/image`              | Upload zdjęcia z aplikacji       |
| `GET`  | `/image/{imageId}`    | Pobranie zdjęcia                 |
| `POST` | `/find/pet`           | Zgłoszenie zaginionego zwierzaka |
| `GET`  | `/status/{requestId}` | Sprawdzenie statusu zgłoszenia   |
