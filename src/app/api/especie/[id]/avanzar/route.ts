import { NextResponse, connection } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import { ErrorEspecie, avanzarDonacion, type EstadoEspecie } from "@/lib/dominio/especie";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Cubre validar, rechazar, cancelar, tránsito, aceptar la entrega (RS) y marcar en uso (grupo).
// La confirmación de recepción del grupo, con evidencia, va por /recepcion.
const PERMITIDOS: EstadoEspecie[] = ["validada", "rechazada", "cancelada", "en_transito", "entregada", "en_uso"];

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  const u = await requireSession();
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 }); }
  const estado = b.estado as EstadoEspecie;
  if (!PERMITIDOS.includes(estado)) return NextResponse.json({ error: "Acción no disponible." }, { status: 400 });
  if (u.rol !== "rs" && u.rol !== "admin" && u.rol !== "donador" && u.rol !== "grupo") return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  const t = (v: unknown) => (typeof v === "string" ? v : undefined);
  const valor = b.valorValidado == null || b.valorValidado === "" ? undefined : Number(b.valorValidado);
  try {
    await conConexion((c) => avanzarDonacion(c, id, estado, { usuarioId: u.id, rol: u.rol as "admin" | "rs" | "donador" | "grupo" },
      { motivo: t(b.motivo), zona: t(b.zona), detalle: t(b.detalle), valorValidado: valor }));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ErrorEspecie) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Error interno." }, { status: 500 });
  }
}
