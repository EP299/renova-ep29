import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import { ACCION_COMPLETAR, ErrorLiberacion, accionRegistrada, evidenciaParaEscrow, verificarCompletable } from "@/lib/dominio/liberacion";
import { changeMilestoneStatus } from "@/lib/trustless/client";
import { esUUID, respuestaGenerica } from "@/lib/trustless/enviar";

// Grupo: arma el XDR sin firmar para marcar el hito como 'Completed' con el hash de la evidencia.
export async function POST(req: Request) {
  await connection();
  const u = await requireRole("grupo");
  const body = await req.json().catch(() => ({}));
  if (!esUUID(body?.hitoId)) return Response.json({ error: "Solicitud inválida." }, { status: 400 });
  const hitoId: string = body.hitoId;
  try {
    const r = await conConexion(async (db) => {
      const d = await verificarCompletable(db, hitoId, u.id);
      if (await accionRegistrada(db, hitoId, ACCION_COMPLETAR)) return null;
      return { d, evidencia: await evidenciaParaEscrow(db, hitoId) };
    });
    if (!r) return Response.json({ ok: true, yaCompletado: true });
    const tx = await changeMilestoneStatus({
      contractId: r.d.escrowId!,
      milestoneIndex: r.d.indice,
      newEvidence: r.evidencia,
      newStatus: "Completed",
      serviceProvider: u.wallet,
    });
    return Response.json({ xdr: tx.xdr });
  } catch (e) {
    if (e instanceof ErrorLiberacion) return Response.json({ error: e.message }, { status: 409 });
    return respuestaGenerica("escrow/hito/completar/preparar", e);
  }
}
