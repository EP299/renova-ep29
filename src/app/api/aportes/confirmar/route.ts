import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { donadorDeUsuario } from "@/lib/dominio/donadores";
import { aportePorHash, puedeAportar, registrarAporte } from "@/lib/dominio/donaciones";
import { sendSignedTransaction } from "@/lib/trustless/client";
import { validarXdrAporte } from "../validar";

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
    if (!c.escrow_id) return Response.json({ error: "La campaña aún no tiene escrow." }, { status: 409 });
    const anonimo = body?.anonimo === true;

    const txHash = validarXdrAporte(body?.signedXdr, u.wallet, c.escrow_id);

    // Reintento de una transacción ya registrada: no se reenvía ni se duplica.
    const previo = await aportePorHash(db(), txHash);
    if (previo?.estado === "confirmado") {
      if (previo.donador_id !== d.id || previo.campana_id !== campanaId) {
        return Response.json({ error: "Esa transacción ya está registrada en otro aporte." }, { status: 409 });
      }
      return Response.json({ ok: true, hash: txHash, repetido: true });
    }

    const v = await puedeAportar(db(), campanaId, body?.monto);
    if (!v.ok) return Response.json({ error: v.error }, { status: 409 });

    // Solo se registra tras un envío exitoso; si falla, no se guarda nada y se puede reintentar.
    const r = await sendSignedTransaction(body.signedXdr);
    if (/fail|error/i.test(String(r?.status ?? ""))) {
      return Response.json({ error: r.message || "La red rechazó la transacción." }, { status: 502 });
    }
    const client = await db().connect();
    try {
      const a = await registrarAporte(client, { campanaId, donadorId: d.id, monto: body.monto, txHash, anonimo });
      return Response.json({ ok: true, hash: txHash, repetido: a.repetido, metaAlcanzada: a.metaAlcanzada });
    } finally {
      client.release();
    }
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Error al confirmar el aporte." }, { status: 400 });
  }
}
