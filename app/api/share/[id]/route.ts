import { accountsConfigured, projectById } from "@/lib/account/store";
import { isEmbroideryId } from "@/lib/embroidery/store";
import { tooManyReads } from "../reads";

/**
 * A project by its link (/workshop?project=<id>): as it is now, read from its owner's account, for anyone who has the
 * link (its id cannot be guessed) — they read it, and keep a copy of their own; nobody but its owner changes it
 * (its account's documents are written by its owner only).
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isEmbroideryId(id)) return Response.json({ error: "gone" }, { status: 404 });
  if (tooManyReads(request)) return Response.json({ error: "busy" }, { status: 429 });
  try {
    const found = accountsConfigured() ? await projectById(id) : null;
    if (found) {
      // What is the owner's own stays out: their library's id of the fabric, and the project's card picture.
      const { preview: _preview, updatedAt: _at, shared: _shared, ...project } = found.project;
      void [_preview, _at, _shared];
      const fabric = project.fabric as { custom?: Record<string, unknown> } | undefined;
      if (fabric?.custom) project.fabric = { ...fabric, custom: { ...fabric.custom, savedId: undefined } };
      return Response.json(project, { headers: { "cache-control": "private, no-store" } });
    }
    return Response.json({ error: "gone" }, { status: 404 });
  } catch (e) {
    console.error("shared project read:", e);
    return Response.json({ error: "unreachable" }, { status: 502 });
  }
}
