import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import { ErrorEscrow, cargarCampanaEscrow, registrarEscrow } from "@/lib/dominio/escrow";
import { ErrorXdr, validarXdrEscrow } from "@/lib/stellar/xdr-escrow";
import { sendSignedTransaction } from "@/lib/trustless/client";
import { esUUID, respuestaGenerica } from "@/lib/trustless/enviar";

// RS: envía el XDR firmado, lee el contractId y aprueba la campaña (solo si el escrow se creó).
export async function POST(req: Request) {
  await connection();
  const u = await requireRole("rs");
  const body = await req.json().catch(() => ({}));
  const campanaId = body?.campanaId;
  if (!esUUID(campanaId))
    return Response.json({ error: "Solicitud inválida." }, { status: 400 });
  try {
    const c = await conConexion((e) => cargarCampanaEscrow(e, campanaId));
    let contractId = c.escrowId;
    let txHash: string | null = null;
    if (!contractId) {
      if (!process.env.TRUSTLESS_API_KEY?.trim())
        return Response.json({ error: "Trustless Work no está configurado." }, { status: 503 });
      const signedXdr = body?.signedXdr;
      if (typeof signedXdr !== "string" || !signedXdr) return Response.json({ error: "Falta la transacción firmada." }, { status: 400 });
      // Despliegue: aún no hay contrato; se exige fuente, firma, 1 sola operación invokeHostFunction, sin fee-bump y vigencia corta.
      const x = validarXdrEscrow(signedXdr, { paso: "deploy", fuente: u.wallet });
      let r;
      try {
        r = await sendSignedTransaction(signedXdr);
      } catch (e) {
        console.error("[escrow/crear/confirmar] envío falló:", e instanceof Error ? e.message : e);
        return Response.json({ error: "No se pudo crear el escrow; la campaña no cambió de estado. Intenta de nuevo." }, { status: 502 });
      }
      if (typeof r?.contractId !== "string" || !/^C[A-Z2-7]{55}$/.test(r.contractId))
        return Response.json({ error: "Trustless Work no devolvió el contrato del escrow; la campaña no cambió de estado." }, { status: 502 });
      contractId = r.contractId;
      txHash = x.hash;
    }
    await conConexion((e) => registrarEscrow(e, { campanaId, contractId: contractId!, txHash, tasa: c.tasa, rsUsuarioId: u.id }));
    return Response.json({ ok: true, contractId });
  } catch (e) {
    if (e instanceof ErrorEscrow) return Response.json({ error: e.message }, { status: 409 });
    if (e instanceof ErrorXdr) return Response.json({ error: e.message }, { status: 400 });
    return respuestaGenerica("escrow/crear/confirmar", e, 500);
  }
}
