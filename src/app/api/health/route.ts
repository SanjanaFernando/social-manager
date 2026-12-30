import { promises as fs } from "node:fs";
import path from "node:path";
import { connection } from "next/server";
import { DATA_DIR } from "@/lib/store";

// Railway health check (no dashboard password). Fails if the data volume isn't writable,
// so a deploy with a missing/misconfigured volume never goes live.
export async function GET() {
  await connection();
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const probe = path.join(DATA_DIR, ".health");
    await fs.writeFile(probe, String(Date.now()));
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ ok: false, error: `Data directory not writable: ${(e as Error).message}` }, { status: 503 });
  }
}
