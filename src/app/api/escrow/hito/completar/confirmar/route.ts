import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import { ACCION_COMPLETAR, ErrorLiberacion, accionRegistrada, registrarPaso, verificarCompletable } from "@/lib/dominio/liberacion";
import { validarXdrEscrow } from "@/lib/dominio/liberacion-xdr";
import { ErrorXdr } from "@/lib/stellar/xdr-escrow";
import { enviarFirmada, esUUID, respuestaGenerica } from "@/lib/trustless/enviar";

// Grupo: valida el XDR firmado, lo envía a Trustless Work y registra el paso (idempotente: si Horizon ya lo tiene, solo se registra).
export async function POST(req: Request) {
  await connection();
  const u = await requireRole("grupo");
  const body = await req.json().catch(() => ({}));
  if (!esUUID(body?.hitoId)) return Response.json({ error: "Solicitud inválida." }, { status: 400 });
  const hitoId: string = body.hitoId;
  try {
    const d = await conConexion(async (db) => {
      const datos = await verificarCompletable(db, hitoId, u.id);
      return { datos, yaHecho: Boolean(await accionRegistrada(db, hitoId, ACCION_COMPLETAR)) };
    });
    if (d.yaHecho) return Response.json({ ok: true, yaCompletado: true });
    const hash = validarXdrEscrow(body.xdr, u.wallet, { escrowId: d.datos.escrowId!, paso: "completar", indice: d.datos.indice });
    const envio = await enviarFirmada(body.xdr, hash);
    if (envio !== "enviada") {
      return Response.json({ error: "No se pudo confirmar la transacción en la red. Intenta de nuevo.", reintentar: envio === "incierta" }, { status: 502 });
    }
    await conConexion((db) => registrarPaso(db, hitoId, ACCION_COMPLETAR, hash, u.id));
    return Response.json({ ok: true, hash });
  } catch (e) {
    if (e instanceof ErrorLiberacion) return Response.json({ error: e.message }, { status: 409 });
    if (e instanceof ErrorXdr) return Response.json({ error: e.message }, { status: 400 });
    return respuestaGenerica("escrow/hito/completar/confirmar", e);
  }
}
