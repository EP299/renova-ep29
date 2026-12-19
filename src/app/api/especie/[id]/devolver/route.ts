import { NextResponse, connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import { ErrorEspecie, rechazarRecepcion } from "@/lib/dominio/especie";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// RS: devuelve la confirmación de recepción (evidencia insuficiente o con datos privados).
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  const u = await requireRole("rs");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  let b: { motivo?: unknown };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 }); }
  try {
    await conConexion((c) => rechazarRecepcion(c, id, { usuarioId: u.id, rol: u.rol === "admin" ? "admin" : "rs" }, typeof b.motivo === "string" ? b.motivo : ""));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ErrorEspecie) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Error interno." }, { status: 500 });
  }
}
