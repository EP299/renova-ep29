import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import {
  ACCION_APROBAR, ErrorLiberacion, accionRegistrada, registrarLiberacion, registrarPaso, verificarAprobable, verificarLiberable,
} from "@/lib/dominio/liberacion";
import { validarXdrEscrow } from "@/lib/dominio/liberacion-xdr";
import { ErrorXdr } from "@/lib/stellar/xdr-escrow";
import { enviarFirmada, esUUID, respuestaGenerica } from "@/lib/trustless/enviar";

// RS: valida el XDR firmado, lo envía y registra el paso; tras 'liberar' marca el hito (y la campaña si era el último).
export async function POST(req: Request) {
  await connection();
  const u = await requireRole("rs");
  const body = await req.json().catch(() => ({}));
  if (!esUUID(body?.hitoId) || (body.paso !== "aprobar" && body.paso !== "liberar")) {
    return Response.json({ error: "Solicitud inválida." }, { status: 400 });
  }
  const hitoId: string = body.hitoId;
  const paso: "aprobar" | "liberar" = body.paso;
  try {
    const previo = await conConexion(async (db) => {
      const h = (await db.query("SELECT estado FROM hito WHERE id = $1", [hitoId])).rows[0];
      if (h?.estado === "liberado") return { estado: "liberado" as const };
      const d = paso === "aprobar" ? await verificarAprobable(db, hitoId) : await verificarLiberable(db, hitoId);
      if (paso === "aprobar" && (await accionRegistrada(db, hitoId, ACCION_APROBAR))) return { estado: "hecho" as const };
      return { estado: "pendiente" as const, d };
    });
    if (previo.estado === "liberado") return Response.json({ ok: true, yaLiberado: true });
    if (previo.estado === "hecho") return Response.json({ ok: true, yaHecho: true });
    const hash = validarXdrEscrow(body.xdr, u.wallet, { escrowId: previo.d.escrowId!, paso, indice: previo.d.indice });
    // Idempotente: si el envío falla pero Horizon ya tiene la transacción, se registra el paso igualmente.
    const envio = await enviarFirmada(body.xdr, hash);
    if (envio !== "enviada") {
      return Response.json({ error: "No se pudo confirmar la transacción en la red. Intenta de nuevo.", reintentar: envio === "incierta" }, { status: 502 });
    }
    if (paso === "aprobar") {
      await conConexion((db) => registrarPaso(db, hitoId, ACCION_APROBAR, hash, u.id));
      return Response.json({ ok: true, hash });
    }
    const r = await conConexion((db) => registrarLiberacion(db, hitoId, hash, u.id));
    return Response.json({ ok: true, hash, campanaCompletada: r.campanaCompletada });
  } catch (e) {
    if (e instanceof ErrorLiberacion) return Response.json({ error: e.message }, { status: 409 });
    if (e instanceof ErrorXdr) return Response.json({ error: e.message }, { status: 400 });
    return respuestaGenerica("escrow/hito/liberar/confirmar", e);
  }
}
