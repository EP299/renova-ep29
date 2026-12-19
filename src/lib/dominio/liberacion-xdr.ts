// Validación servidor del XDR firmado de Trustless Work (un único invokeHostFunction firmado por la wallet de la sesión).
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";

const PASSPHRASE = "Test SDF Network ; September 2015";

/** Verifica fuente y firma; devuelve el hash de la transacción (hex). Lanza Error si no cumple. */
export function validarXdrEscrow(xdr: unknown, fuente: string): string {
  if (typeof xdr !== "string" || xdr.length < 20 || xdr.length > 20000) throw new Error("XDR inválido.");
  let tx;
  try {
    tx = TransactionBuilder.fromXDR(xdr, PASSPHRASE);
  } catch {
    throw new Error("XDR inválido.");
  }
  if ("innerTransaction" in tx) throw new Error("No se aceptan transacciones envolventes.");
  if (tx.source !== fuente) throw new Error("La transacción no pertenece a tu wallet.");
  if (tx.operations.length !== 1 || tx.operations[0].type !== "invokeHostFunction") throw new Error("Las operaciones de la transacción no son las esperadas.");
  const hash = tx.hash();
  const kp = Keypair.fromPublicKey(fuente);
  const firmada = tx.signatures.some((s) => {
    try {
      return kp.verify(hash, Buffer.from(s.signature.value));
    } catch {
      return false;
    }
  });
  if (!firmada) throw new Error("La firma de la transacción no corresponde a tu wallet.");
  return Buffer.from(hash).toString("hex");
}
