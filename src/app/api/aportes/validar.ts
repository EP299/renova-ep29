import { Address, Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { NETWORK_PASSPHRASE } from "@/lib/stellar/sello";

/**
 * Verifica el XDR firmado de un aporte antes de enviarlo y devuelve su hash (hex).
 * Exige: fuente = wallet de la sesión, firma válida de esa wallet y que toda operación
 * invoque el contrato del escrow de la campaña (evita acreditar un aporte con una tx cualquiera).
 * El monto no se verifica (formato del XDR de fund-escrow aún sin confirmar en docs/trustless-work.md).
 */
export function validarXdrAporte(xdr: unknown, wallet: string, escrowId: string): string {
  if (typeof xdr !== "string" || xdr.length < 20 || xdr.length > 20000) throw new Error("XDR inválido.");
  let tx;
  try {
    tx = TransactionBuilder.fromXDR(xdr, NETWORK_PASSPHRASE);
  } catch {
    throw new Error("XDR inválido.");
  }
  if ("innerTransaction" in tx) throw new Error("No se aceptan transacciones envolventes.");
  if (tx.source !== wallet) throw new Error("La transacción no pertenece a tu wallet.");
  const hash = tx.hash();
  const kp = Keypair.fromPublicKey(wallet);
  const firmada = tx.signatures.some((s) => {
    try {
      return kp.verify(hash, Buffer.from(s.signature.value));
    } catch {
      return false;
    }
  });
  if (!firmada) throw new Error("La transacción no está firmada por tu wallet.");
  const falla = () => new Error("La transacción no corresponde al fondeo del escrow de esta campaña.");
  if (tx.operations.length < 1) throw falla();
  for (const op of tx.operations) {
    if (op.type !== "invokeHostFunction") throw falla();
    if (op.source !== undefined && op.source !== wallet) throw falla();
    try {
      const fn = op.func as unknown as {
        switch(): { name: string };
        invokeContract(): { contractAddress(): Parameters<typeof Address.fromScAddress>[0] };
      };
      if (fn.switch().name !== "hostFunctionTypeInvokeContract") throw falla();
      if (Address.fromScAddress(fn.invokeContract().contractAddress()).toString() !== escrowId) throw falla();
    } catch {
      throw falla();
    }
  }
  return Buffer.from(hash).toString("hex");
}
