import { q } from "@/lib/db";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const [m] = await q<{ mime: string; bytes: Uint8Array }>("SELECT mime, bytes FROM media WHERE id = $1", [id]);
  if (!m) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(m.bytes), {
    headers: {
      "Content-Type": m.mime,
      // Media ids are immutable: a new upload gets a new id.
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
