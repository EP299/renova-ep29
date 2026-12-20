import { connection } from "next/server";
import { conConexion } from "@/lib/dominio/campanas-db";
import { imagenPublica } from "@/lib/dominio/imagenes";

// Público: sirve la foto de un grupo o la portada de una campaña visible. El id cambia en cada subida, así que se puede cachear.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await ctx.params;
  const img = await conConexion((c) => imagenPublica(c, id));
  if (!img) return new Response("No encontrada", { status: 404 });
  return new Response(new Uint8Array(img.datos), {
    headers: {
      "Content-Type": img.mime,
      "Cache-Control": "public, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
