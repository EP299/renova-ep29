import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { donadorDeUsuario } from "@/lib/dominio/donadores";
import { puedeAportar } from "@/lib/dominio/donaciones";
import { fundEscrow } from "@/lib/trustless/client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  await connection();
  const u = await requireRole("donador");
  const body = await req.json().catch(() => ({}));
  try {
    const d = await donadorDeUsuario(db(), u.id);
    if (!d || d.estado !== "verificado") return Response.json({ error: "Tu cuenta aún no está verificada para donar." }, { status: 403 });
    const campanaId = typeof body?.campanaId === "string" && UUID.test(body.campanaId) ? body.campanaId : null;
    if (!campanaId) return Response.json({ error: "Campaña no válida." }, { status: 400 });
    const c = (await db().query("SELECT escrow_id FROM campana WHERE id = $1", [campanaId])).rows[0];
    if (!c) return Response.json({ error: "Campaña no encontrada." }, { status: 404 });
    const v = await puedeAportar(db(), campanaId, body?.monto);
    if (!v.ok) return Response.json({ error: v.error }, { status: 409 });
    if (!c.escrow_id) return Response.json({ error: "La campaña aún no tiene escrow." }, { status: 409 });
    const { xdr } = await fundEscrow({ contractId: c.escrow_id, signer: u.wallet, amount: body.monto });
    return Response.json({ xdr });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Error al preparar el aporte." }, { status: 502 });
  }
}
