import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import crypto from "node:crypto";

export const runtime = "nodejs";

const UPLOAD_DIR = join(process.cwd(), "uploads");

function makeFileName(): string {
    const ts = new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 15); // YYYYMMDDhhmmss
    const rnd = crypto.randomBytes(4).toString("hex");
    return `${ts}_${rnd}.jpg`;
}

export async function PUT(req: NextRequest) {
    const ct = (req.headers.get("content-type") || "").toLowerCase();
    if (!ct.includes("image/jpeg")) {
        return NextResponse.json(
            { error: "Content-Type must be image/jpeg" },
            { status: 415 }
        );
    }

    const buf = Buffer.from(await req.arrayBuffer());
    if (buf.length === 0) {
        return NextResponse.json({ error: "Empty body" }, { status: 400 });
    }
    if (buf.length > 5 * 1024 * 1024) {
        // ewentualny limit 5MB – dostosuj według potrzeb
        return NextResponse.json({ error: "Image too large" }, { status: 413 });
    }

    await mkdir(UPLOAD_DIR, { recursive: true });
    const filename = makeFileName();
    const filepath = join(UPLOAD_DIR, filename);
    await writeFile(filepath, buf);

    return NextResponse.json(
        { status: "stored", id: filename, bytes: buf.length },
        { status: 201 }
    );
}
