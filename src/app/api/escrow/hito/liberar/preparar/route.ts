import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import {
  ACCION_APROBAR, ACCION_LIBERAR, ErrorLiberacion, accionRegistrada, verificarAprobable, verificarLiberable,
} from "@/lib/dominio/liberacion";
import { approveMilestone, releaseMilestoneFunds } from "@/lib/trustless/client";

// RS: arma el XDR sin firmar del paso 'aprobar' o 'liberar' de un hito.
export async function POST(req: Request) {
  await connection();
  const u = await requireRole("rs");
  const body = await req.json().catch(() => ({}));
  if (typeof body?.hitoId !== "string" || (body.paso !== "aprobar" && body.paso !== "liberar")) {
    return Response.json({ error: "Solicitud inválida." }, { status: 400 });
  }
  const hitoId: string = body.hitoId;
  const paso: "aprobar" | "liberar" = body.paso;
  try {
    const r = await conConexion(async (db) => {
      if (await accionRegistrada(db, hitoId, ACCION_LIBERAR)) return null;
      if (paso === "aprobar") {
        const d = await verificarAprobable(db, hitoId);
        if (await accionRegistrada(db, hitoId, ACCION_APROBAR)) return null;
        return d;
      }
      return verificarLiberable(db, hitoId);
    });
    if (!r) return Response.json({ ok: true, yaHecho: true });
    const input = { contractId: r.escrowId!, milestoneIndex: r.indice };
    const tx = paso === "aprobar"
      ? await approveMilestone({ ...input, approver: u.wallet })
      : await releaseMilestoneFunds({ ...input, releaseSigner: u.wallet });
    return Response.json({ xdr: tx.xdr });
  } catch (e) {
    if (e instanceof ErrorLiberacion) return Response.json({ error: e.message }, { status: 409 });
    return Response.json({ error: e instanceof Error ? e.message : "Error al preparar la transacción." }, { status: 502 });
  }
}
