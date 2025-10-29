import { NextResponse } from "next/server";
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";

export const runtime = "nodejs";

const UPLOAD_DIR = join(process.cwd(), "uploads");

export async function GET() {
    console.log("Listing captured images");
    try {
        const files = await readdir(UPLOAD_DIR).catch(() => []);
        const jpgs = files.filter((f) => f.toLowerCase().endsWith(".jpg"));

        const entries = await Promise.all(
            jpgs.map(async (name) => {
                const s = await stat(join(UPLOAD_DIR, name));
                return {
                    id: name,
                    size: s.size,
                    created: new Date(s.mtimeMs).toISOString()
                };
            })
        );

        // najnowsze na górze
        entries.sort((a, b) => (a.created < b.created ? 1 : -1));
        return NextResponse.json(entries);
    } catch (e) {
        return NextResponse.json({ error: "Failed to list files" }, { status: 500 });
    }
}
