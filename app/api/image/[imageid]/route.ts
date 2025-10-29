// app/api/image/[imageid]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { readFile, stat, unlink } from "node:fs/promises";
import { join, basename } from "node:path";

export const runtime = "nodejs";

const UPLOAD_DIR = join(process.cwd(), "uploads");

// prosta walidacja ID (tylko nazwy plików, bez ścieżek)
function isSafeId(id: string) {
    if (id !== basename(id)) return false;
    return /^[\w.\-+]+$/.test(id);
}

// GET /api/image/[imageid] – zwraca obraz
export async function GET(
    _req: NextRequest,
    { params }: { params: Promise<{ imageid: string }> } // <-- asynchroniczne params
) {
    const { imageid } = await params; // <-- await

    if (!isSafeId(imageid)) {
        return NextResponse.json({ error: "Invalid image id" }, { status: 400 });
    }

    const filepath = join(UPLOAD_DIR, imageid);

    try {
        const s = await stat(filepath);
        if (!s.isFile()) throw new Error("not file");
        const file = await readFile(filepath);
        return new NextResponse(file, {
            status: 200,
            headers: {
                "Content-Type": "image/jpeg",
                "Content-Length": String(file.length),
                "Cache-Control": "public, max-age=31536000, immutable",
            },
        });
    } catch {
        return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }
}

// DELETE /api/image/[imageid] – usuwa obraz
export async function DELETE(
    _req: NextRequest,
    { params }: { params: Promise<{ imageid: string }> } // <-- asynchroniczne params
) {
    const { imageid } = await params; // <-- await

    if (!isSafeId(imageid)) {
        return NextResponse.json({ error: "Invalid image id" }, { status: 400 });
    }

    const filepath = join(UPLOAD_DIR, imageid);

    try {
        const s = await stat(filepath);
        if (!s.isFile()) throw new Error("not file");
        await unlink(filepath);
        return NextResponse.json({ success: true, message: `Deleted ${imageid}` }, { status: 200 });
    } catch (err) {
        console.error("DELETE /api/image:", err);
        return NextResponse.json({ error: "Image not found or cannot delete" }, { status: 404 });
    }
}
