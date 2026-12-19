// Validación servidor de XDR firmados por el usuario y consulta de trustline (solo datos públicos).
import { TransactionBuilder, Asset } from "@stellar/stellar-sdk";
import { ASSET_CODE, NETWORK_PASSPHRASE, getServer } from "@/lib/stellar/sello";

export type TipoTx = "trustline" | "configurar" | "emision";

/** Verifica fuente y operaciones exactas del XDR firmado antes de enviarlo. Lanza Error si no cumple. */
export function validarXdrFirmado(
  xdr: unknown,
  tipo: TipoTx,
  o: { fuente: string; issuer: string; grupoWallet?: string },
): void {
  if (typeof xdr !== "string" || xdr.length < 20 || xdr.length > 20000) throw new Error("XDR inválido.");
  let tx;
  try {
    tx = TransactionBuilder.fromXDR(xdr, NETWORK_PASSPHRASE);
  } catch {
    throw new Error("XDR inválido.");
  }
  if ("innerTransaction" in tx) throw new Error("No se aceptan transacciones envolventes.");
  if (tx.source !== o.fuente) throw new Error("La transacción no pertenece a tu wallet.");
  if (tx.signatures.length === 0) throw new Error("La transacción no está firmada.");
  const ops = tx.operations;
  if (ops.some((op) => op.source !== undefined && op.source !== o.fuente)) throw new Error("Operaciones no permitidas.");
  const mismo = (a: Asset) => a.getCode() === ASSET_CODE && a.getIssuer() === o.issuer;
  const falla = () => new Error("Las operaciones de la transacción no son las esperadas.");

  if (tipo === "trustline") {
    if (ops.length !== 1 || ops[0].type !== "changeTrust") throw falla();
    const op = ops[0];
    if (!(op.line instanceof Asset) || !mismo(op.line)) throw falla();
  } else if (tipo === "configurar") {
    if (ops.length !== 1 || ops[0].type !== "setOptions") throw falla();
  } else {
    if (ops.length !== 2 || ops[0].type !== "setTrustLineFlags" || ops[1].type !== "payment") throw falla();
    const [a, b] = ops;
    if (a.trustor !== o.grupoWallet || !mismo(a.asset) || a.flags.authorized !== true) throw falla();
    if (b.destination !== o.grupoWallet || !mismo(b.asset) || Number(b.amount) !== 1) throw falla();
  }
}

/** ¿La wallet ya creó la trustline hacia RENOVA:issuer? */
export async function tieneTrustline(wallet: string, issuer: string): Promise<boolean> {
  try {
    const a = await getServer().accounts().accountId(wallet).call();
    return a.balances.some((b) => "asset_code" in b && b.asset_code === ASSET_CODE && b.asset_issuer === issuer);
  } catch {
    return false;
  }
}
