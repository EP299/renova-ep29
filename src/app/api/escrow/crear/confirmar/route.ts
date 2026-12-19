import { connection } from "next/server";
import { Networks, TransactionBuilder } from "@stellar/stellar-sdk";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import { ErrorEscrow, cargarCampanaEscrow, registrarEscrow } from "@/lib/dominio/escrow";
import { sendSignedTransaction } from "@/lib/trustless/client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fuenteDelXdr(xdr: string): string {
  const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
  return "innerTransaction" in tx ? tx.innerTransaction.source : tx.source;
}

// RS: envía el XDR firmado, lee el contractId y aprueba la campaña (solo si el escrow se creó).
export async function POST(req: Request) {
  await connection();
  const u = await requireRole("rs");
  const body = await req.json().catch(() => ({}));
  const campanaId = body?.campanaId;
  if (typeof campanaId !== "string" || !UUID.test(campanaId))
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
      let fuente: string;
      try { fuente = fuenteDelXdr(signedXdr); } catch { return Response.json({ error: "La transacción firmada no es válida." }, { status: 400 }); }
      if (fuente !== u.wallet) return Response.json({ error: "La transacción debe estar firmada por tu wallet." }, { status: 403 });
      let r;
      try {
        r = await sendSignedTransaction(signedXdr);
      } catch (e) {
        return Response.json(
          { error: `Trustless Work no pudo crear el escrow; la campaña no cambió de estado. ${e instanceof Error ? e.message : ""}`.trim() },
          { status: 502 },
        );
      }
      if (!r?.contractId)
        return Response.json({ error: "Trustless Work no devolvió el contrato del escrow; la campaña no cambió de estado." }, { status: 502 });
      contractId = r.contractId;
      const h = (r as unknown as { hash?: unknown; txHash?: unknown }).hash ?? (r as unknown as { txHash?: unknown }).txHash;
      txHash = typeof h === "string" ? h : null;
    }
    await conConexion((e) => registrarEscrow(e, { campanaId, contractId: contractId!, txHash, tasa: c.tasa, rsUsuarioId: u.id }));
    return Response.json({ ok: true, contractId });
  } catch (e) {
    if (e instanceof ErrorEscrow) return Response.json({ error: e.message }, { status: 409 });
    console.error(e);
    return Response.json({ error: "Error interno al registrar el escrow." }, { status: 500 });
  }
}
