import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import {
  ACCION_APROBAR, ErrorLiberacion, accionRegistrada, registrarLiberacion, registrarPaso, verificarAprobable, verificarLiberable,
} from "@/lib/dominio/liberacion";
import { validarXdrEscrow } from "@/lib/dominio/liberacion-xdr";
import { sendSignedTransaction } from "@/lib/trustless/client";

// RS: valida el XDR firmado, lo envía y registra el paso; tras 'liberar' marca el hito (y la campaña si era el último).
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
    const estado = await conConexion(async (db) => {
      const h = (await db.query("SELECT estado FROM hito WHERE id = $1", [hitoId])).rows[0];
      if (h?.estado === "liberado") return "liberado";
      if (paso === "aprobar") {
        await verificarAprobable(db, hitoId);
        return (await accionRegistrada(db, hitoId, ACCION_APROBAR)) ? "hecho" : "pendiente";
      }
      await verificarLiberable(db, hitoId);
      return "pendiente";
    });
    if (estado === "liberado") return Response.json({ ok: true, yaLiberado: true });
    if (estado === "hecho") return Response.json({ ok: true, yaHecho: true });
    const hash = validarXdrEscrow(body.xdr, u.wallet);
    await sendSignedTransaction(body.xdr);
    if (paso === "aprobar") {
      await conConexion((db) => registrarPaso(db, hitoId, ACCION_APROBAR, hash, u.id));
      return Response.json({ ok: true, hash });
    }
    const r = await conConexion((db) => registrarLiberacion(db, hitoId, hash, u.id));
    return Response.json({ ok: true, hash, campanaCompletada: r.campanaCompletada });
  } catch (e) {
    if (e instanceof ErrorLiberacion) return Response.json({ error: e.message }, { status: 409 });
    return Response.json({ error: e instanceof Error ? e.message : "Error al confirmar la transacción." }, { status: 400 });
  }
}
