"use client";

import { useCallback, useState } from "react";
import { Formik, Form, Field, ErrorMessage } from "formik";
import * as Yup from "yup";
import { useDropzone, FileRejection } from "react-dropzone";
import { IoImagesOutline } from "react-icons/io5";
import { ApiClient } from "@/utils/api";

/** -------- Types & constants -------- */
export type ReportFormValues = {
    name: string;            // nazwa zwierzaka
    lastSeen: string;        // datetime-local
    lastSeenPlace: string;   // miejsce (na razie tylko do opisu)
    description: string;
    images: File[];
};

const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_IMAGE_MB = 8;
const MAX_IMAGE_BYTES = MAX_IMAGE_MB * 1024 * 1024;

const formatBytes = (b: number) => {
    if (b < 1024) return `${b} B`;
    if (b < 1024 ** 2) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / 1024 ** 2).toFixed(1)} MB`;
};

const Schema = Yup.object({
    name: Yup.string().required("Pole wymagane"),
    lastSeen: Yup.string()
        .required("Podaj datę i czas")
        .test("not-in-future", "Data nie może być w przyszłości", (val) => {
            if (!val) return false;
            const input = new Date(val);
            const now = new Date();
            return input.getTime() <= now.getTime();
        }),
    lastSeenPlace: Yup.string().required("Pole wymagane"),
    description: Yup.string().max(1200, "Za długi opis"),
    images: Yup.array()
        .of(Yup.mixed<File>().required())
        .min(1, "Dodaj zdjęcie zwierzęcia")
        .max(1, "Możesz dodać tylko 1 zdjęcie")
        .test("file-type", "Dozwolone formaty: JPG, PNG, WEBP", (files) =>
            (files ?? []).every((f) => ALLOWED_MIME.includes(f.type as any))
        )
        .test("file-size", `Maksymalny rozmiar pliku: ${MAX_IMAGE_MB} MB`, (files) =>
            (files ?? []).every((f) => f.size <= MAX_IMAGE_BYTES)
        ),
});

/** -------- Spinner -------- */
function Spinner({ className = "" }: { className?: string }) {
    return (
        <span
            className={`inline-block rounded-full border-2 border-current border-r-transparent animate-spin ${className}`}
            aria-hidden
        />
    );
}

/** -------- Helpers -------- */
function buildTrackingLink(id: string, trackUrl?: string) {
    if (trackUrl) return trackUrl;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return `${origin}/sledzenie/${encodeURIComponent(id)}`;
}

/** -------- Modal -------- */
function SuccessModal({
                          isOpen,
                          reportId,
                          trackingUrl,
                          onClose,
                      }: {
    isOpen: boolean;
    reportId: string | null;
    trackingUrl: string | null;
    onClose: () => void;
}) {
    if (!isOpen) return null;

    const copyLink = async () => {
        if (!trackingUrl) return;
        try {
            await navigator.clipboard.writeText(trackingUrl);
        } catch {
            // fallback: nic
        }
    };

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
            <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md">
                <h3 className="text-2xl font-semibold text-main mb-2 text-center">
                    Zgłoszenie wysłane!
                </h3>
                <p className="text-gray-700 mb-2 text-center">
                    Dziękujemy za zgłoszenie. Oto numer Twojego zgłoszenia:
                </p>
                <p className="text-lg font-mono font-bold text-main text-center mb-6">
                    {reportId}
                </p>

                <div className="mb-4">
                    <label className="block text-sm font-medium mb-1">
                        Link do śledzenia zgłoszenia
                    </label>
                    <div className="flex gap-2">
                        <input
                            readOnly
                            value={trackingUrl ?? ""}
                            className="flex-1 rounded-xl border border-black/10 px-3 py-2 text-sm"
                        />
                        <button
                            type="button"
                            onClick={copyLink}
                            className="rounded-xl border border-black/10 px-3 py-2 text-sm hover:bg-black/5"
                        >
                            Kopiuj
                        </button>
                    </div>
                    <a
                        href={trackingUrl ?? "#"}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-3 inline-flex w-full justify-center rounded-xl bg-main px-4 py-2 text-white hover:bg-main/90"
                    >
                        Otwórz stronę śledzenia
                    </a>
                </div>

                <button
                    onClick={onClose}
                    className="w-full mt-2 rounded-xl border border-black/10 px-4 py-2 hover:bg-black/5"
                >
                    Zamknij
                </button>
            </div>
        </div>
    );
}

/** -------- Main form -------- */
export default function ReportForm({ onSubmitted }: { onSubmitted?: () => void }) {
    const [serverError, setServerError] = useState<string | null>(null);
    const [reportId, setReportId] = useState<string | null>(null);
    const [trackingUrl, setTrackingUrl] = useState<string | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);

    const initialValues: ReportFormValues = {
        name: "",
        lastSeen: "",
        lastSeenPlace: "",
        description: "",
        images: [],
    };

    const handleModalClose = () => {
        setIsModalOpen(false);
        setReportId(null);
        setTrackingUrl(null);
    };

    const api = new ApiClient();

    return (
        <>
            <Formik
                initialValues={initialValues}
                validationSchema={Schema}
                onSubmit={async (values, { setSubmitting, resetForm }) => {
                    setServerError(null);
                    try {
                        // 1) Upload zdjęcia, żeby dostać imageId
                        const primaryImage = values.images[0];
                        const upload = await api.uploadImage(primaryImage, {
                            label: values.name,
                            description:
                                values.description?.trim()
                                    ? values.description
                                    : `Ostatnio widziany: ${values.lastSeenPlace || "brak danych"}`,
                        });

                        // 2) Złóż kompletne FindPetRequest z domyślnymi wartościami (na czas mocków)
                        const payload = {
                            firstName: "Anon",           // TODO: zastąp danymi właściciela
                            lastName: "Użytkownik",      // TODO
                            email: "anon@example.com",   // TODO
                            phone: "000000000",          // TODO
                            species: "DOG" as const,     // TODO: wybór z UI
                            petName: values.name,
                            breed: "Unknown",            // TODO: z UI
                            gender: "MALE" as const,     // TODO: z UI
                            petAge: 0,                   // TODO: z UI
                            photosId: [upload.imageId],
                            missingDateTime: new Date(values.lastSeen).toISOString(),
                        };

                        const response = await api.reportMissing(payload);

                        // 3) Modal + reset
                        setReportId(response.requestId.toString());
                        setTrackingUrl(buildTrackingLink(response.requestId.toString()));
                        setIsModalOpen(true);

                        resetForm();
                        onSubmitted?.();
                    } catch (e) {
                        console.error(e);
                        setServerError("Nie udało się zapisać zgłoszenia. Spróbuj ponownie.");
                    } finally {
                        setSubmitting(false);
                    }
                }}
            >
                {({ isSubmitting, setFieldValue, setFieldError, values, errors, touched }) => {
                    const onDrop = useCallback(
                        (acceptedFiles: File[], fileRejections: FileRejection[]) => {
                            if (fileRejections.length) {
                                const first = fileRejections[0];
                                const msg =
                                    first.errors[0]?.code === "file-too-large"
                                        ? `Plik jest za duży (max ${MAX_IMAGE_MB} MB)`
                                        : first.errors[0]?.code === "file-invalid-type"
                                            ? "Nieprawidłowy typ pliku (dozwolone: JPG, PNG, WEBP)"
                                            : "Nie udało się dodać pliku";
                                setFieldError("images", msg);
                                return;
                            }
                            setFieldValue("images", acceptedFiles.slice(0, 1), true);
                        },
                        [setFieldError, setFieldValue]
                    );

                    const { getRootProps, getInputProps, isDragActive } = useDropzone({
                        onDrop,
                        maxFiles: 1,
                        multiple: false,
                        accept: {
                            "image/jpeg": [".jpg", ".jpeg"],
                            "image/png": [".png"],
                            "image/webp": [".webp"],
                        },
                        maxSize: MAX_IMAGE_BYTES,
                    });

                    const hasImageError = touched.images && !!errors.images;

                    return (
                        <div className="relative" id={"report"}>
                            <Form className="bg-white/70 p-8 shadow-xl ring-1 ring-black/5 backdrop-blur-sm dark:bg-white/10 rounded-2xl">
                                <h2 className="text-3xl font-semibold text-center text-main">
                                    Formularz zgłoszeniowy
                                </h2>

                                <div className="grid grid-cols-1 gap-5 mt-6">
                                    <div>
                                        <label className="block text-sm font-medium">Imię zwierzaka *</label>
                                        <Field
                                            name="name"
                                            type="text"
                                            placeholder="Np. Luna"
                                            className="mt-1 w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:ring-2 focus:ring-main/30"
                                        />
                                        <ErrorMessage name="name" component="p" className="mt-1 text-xs text-red-600" />
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium">Ostatnio widziany — data i czas *</label>
                                        <Field
                                            name="lastSeen"
                                            type="datetime-local"
                                            className="mt-1 w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:ring-2 focus:ring-main/30"
                                        />
                                        <ErrorMessage name="lastSeen" component="p" className="mt-1 text-xs text-red-600" />
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium">Miejsce ostatniego kontaktu *</label>
                                        <Field
                                            name="lastSeenPlace"
                                            type="text"
                                            placeholder="Np. Warszawa, ul. Leśna 12"
                                            className="mt-1 w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:ring-2 focus:ring-main/30"
                                        />
                                        <ErrorMessage name="lastSeenPlace" component="p" className="mt-1 text-xs text-red-600" />
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium">Opis (opcjonalnie)</label>
                                        <Field
                                            as="textarea"
                                            name="description"
                                            rows={5}
                                            placeholder="Znaki szczególne, obroża, chip, itp."
                                            className="mt-1 w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:ring-2 focus:ring-main/30"
                                        />
                                        <ErrorMessage name="description" component="p" className="mt-1 text-xs text-red-600" />
                                    </div>

                                    {/* Images */}
                                    <div>
                                        <label className="block text-sm font-medium">Zdjęcie zwierzęcia *</label>
                                        <div
                                            {...getRootProps()}
                                            className={[
                                                "bg-white text-gray-500 border shadow-sm rounded-xl p-5 cursor-pointer transition-colors",
                                                "border-black/10 hover:bg-main/10",
                                                isDragActive ? "ring-2 ring-main/40 bg-main/5" : "",
                                                hasImageError ? "border-red-400 ring-2 ring-red-300" : "",
                                            ].join(" ")}
                                        >
                                            <input {...getInputProps()} />
                                            <div className="flex gap-2 justify-center items-center">
                                                <IoImagesOutline className="text-5xl mr-2" />
                                                <div className="flex flex-col text-center">
                                                    <span>Przeciągnij i upuść lub kliknij, aby wybrać</span>
                                                    <span>Dozwolone: PNG, JPG, WEBP — max {MAX_IMAGE_MB} MB</span>
                                                </div>
                                            </div>
                                        </div>

                                        {values.images.length > 0 && (
                                            <div className="mt-3 flex items-center justify-between rounded-lg border border-black/10 p-3">
                                                <div className="text-sm">
                                                    <strong>{values.images[0].name}</strong>{" "}
                                                    <span className="text-foreground/60">
                            ({formatBytes(values.images[0].size)})
                          </span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setFieldValue("images", [], true)}
                                                    className="text-sm px-3 py-1 rounded-lg border border-black/10 hover:bg-black/5"
                                                >
                                                    Usuń
                                                </button>
                                            </div>
                                        )}
                                        <ErrorMessage name="images" component="p" className="mt-1 text-xs text-red-600" />
                                    </div>
                                </div>

                                {serverError && <p className="mt-4 text-sm text-red-600">{serverError}</p>}

                                <div className="mt-6">
                                    <button
                                        type="submit"
                                        disabled={isSubmitting}
                                        className="w-full rounded-xl bg-main px-4 py-3 text-white shadow disabled:opacity-60 flex items-center justify-center gap-2"
                                    >
                                        {isSubmitting && <Spinner className="h-4 w-4" />}
                                        {isSubmitting ? "Wysyłanie…" : "Wyślij zgłoszenie"}
                                    </button>
                                </div>
                            </Form>

                            {isSubmitting && (
                                <div className="absolute inset-0 rounded-2xl bg-black/10 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
                                    <div className="flex items-center gap-3 px-4 py-2 rounded-xl bg-white/90 shadow">
                                        <Spinner className="h-5 w-5" />
                                        <span className="text-sm">Przesyłanie plików…</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                }}
            </Formik>

            {/* Modal z linkiem do śledzenia */}
            <SuccessModal
                isOpen={isModalOpen}
                reportId={reportId}
                trackingUrl={trackingUrl}
                onClose={handleModalClose}
            />
        </>
    );
}
