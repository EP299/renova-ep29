import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import { ACCION_COMPLETAR, ErrorLiberacion, accionRegistrada, registrarPaso, verificarCompletable } from "@/lib/dominio/liberacion";
import { validarXdrEscrow } from "@/lib/dominio/liberacion-xdr";
import { sendSignedTransaction } from "@/lib/trustless/client";

// Grupo: valida el XDR firmado, lo envía a Trustless Work y registra el paso.
export async function POST(req: Request) {
  await connection();
  const u = await requireRole("grupo");
  const body = await req.json().catch(() => ({}));
  if (typeof body?.hitoId !== "string") return Response.json({ error: "Solicitud inválida." }, { status: 400 });
  const hitoId: string = body.hitoId;
  try {
    const yaHecho = await conConexion(async (db) => {
      await verificarCompletable(db, hitoId, u.id);
      return Boolean(await accionRegistrada(db, hitoId, ACCION_COMPLETAR));
    });
    if (yaHecho) return Response.json({ ok: true, yaCompletado: true });
    const hash = validarXdrEscrow(body.xdr, u.wallet);
    await sendSignedTransaction(body.xdr);
    await conConexion((db) => registrarPaso(db, hitoId, ACCION_COMPLETAR, hash, u.id));
    return Response.json({ ok: true, hash });
  } catch (e) {
    if (e instanceof ErrorLiberacion) return Response.json({ error: e.message }, { status: 409 });
    return Response.json({ error: e instanceof Error ? e.message : "Error al confirmar la transacción." }, { status: 400 });
  }
}
