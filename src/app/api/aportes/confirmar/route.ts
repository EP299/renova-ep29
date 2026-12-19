import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { conConexion } from "@/lib/dominio/campanas-db";
import { donadorDeUsuario } from "@/lib/dominio/donadores";
import { ErrorAporte, confirmarAporte, marcarAporteFallido, registrarAceptacionFondo, reservarAporte } from "@/lib/dominio/donaciones";
import { ErrorXdr, montoAStroops, stroopsAMonto } from "@/lib/stellar/xdr-escrow";
import { enviarFirmada, esUUID, respuestaGenerica } from "@/lib/trustless/enviar";
import { validarXdrAporte } from "../validar";

const REINTENTAR = "No pudimos confirmar tu aporte todavía. Usa «Reintentar registro»: no se cobrará dos veces.";

export async function POST(req: Request) {
  await connection();
  const u = await requireRole("donador");
  const body = await req.json().catch(() => ({}));
  try {
    const d = await donadorDeUsuario(db(), u.id);
    if (!d || d.estado !== "verificado") return Response.json({ error: "Tu cuenta aún no está verificada para donar." }, { status: 403 });
    const campanaId = esUUID(body?.campanaId) ? body.campanaId : null;
    if (!campanaId) return Response.json({ error: "Campaña no válida." }, { status: 400 });
    const c = (await db().query("SELECT escrow_id FROM campana WHERE id = $1", [campanaId])).rows[0];
    if (body?.aceptaFondoRS !== true) return Response.json({ error: "Debes aceptar el destino de los fondos no liberados." }, { status: 400 });
    if (!c) return Response.json({ error: "Campaña no encontrada." }, { status: 404 });
    if (!c.escrow_id) return Response.json({ error: "La campaña aún no tiene escrow." }, { status: 409 });
    const anonimo = body?.anonimo === true;

    // 1) Validar el contenido del XDR; el monto que se guarda es el hallado en el XDR (no el del cuerpo).
    const esperado = montoAStroops(body?.monto);
    const x = validarXdrAporte(body?.signedXdr, u.wallet, c.escrow_id, esperado);
    if (x.amountStroops === undefined) throw new ErrorXdr("No se pudo leer el monto de la transacción.");
    const monto = stroopsAMonto(x.amountStroops);
    if (x.amountStroops !== esperado) throw new ErrorXdr("El monto de la transacción no coincide con el indicado.");
    const txHash = x.hash;

    // 2) Reservar como 'pendiente' ANTES de enviar (bajo bloqueo de la campaña).
    const r = await conConexion((e) => reservarAporte(e, { campanaId, donadorId: d.id, monto, txHash, anonimo }));
    await conConexion((e) => registrarAceptacionFondo(e, r.id, u.id));
    if (r.estado === "confirmado") return Response.json({ ok: true, hash: txHash, repetido: true });

    // 3) Enviar; si falla, Horizon decide si en realidad ya quedó en la red.
    const envio = await enviarFirmada(body.signedXdr, txHash);
    if (envio === "rechazada") {
      await conConexion((e) => marcarAporteFallido(e, txHash));
      return Response.json({ error: "La red rechazó la transacción. No se registró el aporte." }, { status: 502 });
    }
    if (envio === "incierta") return Response.json({ error: REINTENTAR, reintentar: true }, { status: 502 });

    // 4) Confirmar (y pasar a en_ejecucion si se alcanzó la meta) bajo el mismo bloqueo.
    const a = await conConexion((e) => confirmarAporte(e, txHash));
    return Response.json({ ok: true, hash: txHash, repetido: a.repetido, metaAlcanzada: a.metaAlcanzada });
  } catch (e) {
    if (e instanceof ErrorAporte) return Response.json({ error: e.message }, { status: 409 });
    if (e instanceof ErrorXdr) return Response.json({ error: e.message }, { status: 400 });
    return respuestaGenerica("aportes/confirmar", e, 500);
  }
}
