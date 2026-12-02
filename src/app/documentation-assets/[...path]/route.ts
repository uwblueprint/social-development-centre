import { readFile } from "node:fs/promises";
import path from "node:path";
import { getCurrentAdmin } from "@/app/admin/_data/session";

/** Serves the user guide's screenshots and diagrams (`docs/user-guide/img/**.png|svg`) to the Documentation page. */
const IMG_DIR = path.join(process.cwd(), "docs", "user-guide", "img");

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (!(await getCurrentAdmin())) return new Response("Not found", { status: 404 });
  const segments = (await params).path;
  // Only plain file names: no "..", no other file types.
  const name = segments.at(-1) ?? "";
  const svg = name.endsWith(".svg");
  if (!segments.every((s) => /^[a-z0-9-]+(\.(png|svg))?$/.test(s)) || !(svg || name.endsWith(".png"))) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const file = await readFile(path.join(IMG_DIR, ...segments));
    return new Response(new Uint8Array(file), {
      headers: {
        "Content-Type": svg ? "image/svg+xml" : "image/png",
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        // Diagrams are our own files, but an SVG opened on its own could run script: allow styles only.
        ...(svg ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" } : {}),
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
