import { promises as fs } from "node:fs";
import { mediaFilePath, mimeFor } from "@/lib/media";

// Public (no dashboard password) so Instagram/Meta servers can download uploaded media.
// File names are random UUIDs, so they can't be guessed.
export async function GET(_req: Request, ctx: RouteContext<"/api/media/[file]">) {
  const { file } = await ctx.params;
  const p = mediaFilePath(file);
  if (!p) return new Response("Not found", { status: 404 });
  try {
    const buf = await fs.readFile(p);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": mimeFor(file),
        "Content-Length": String(buf.length),
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
