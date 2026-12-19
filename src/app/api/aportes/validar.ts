import { validarXdrEscrow, type ResultadoXdr } from "@/lib/stellar/xdr-escrow";

/** Valida el XDR firmado de un aporte (fund) con el validador estricto compartido. */
export function validarXdrAporte(xdr: unknown, wallet: string, escrowId: string, montoStroops: bigint): ResultadoXdr {
  return validarXdrEscrow(xdr, { paso: "fund", fuente: wallet, escrowId, montoStroops });
}
