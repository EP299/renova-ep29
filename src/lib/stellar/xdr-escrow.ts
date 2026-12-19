// Validador estricto y compartido de los XDR firmados de Trustless Work (escrow Soroban).
// Puro (sin red ni alias "@/"): se prueba con scripts/test-xdr-escrow.mjs.
// IMPORTANTE: los nombres exactos de función y el orden de argumentos de fund/approve/release NO se
// observaron en la red; por eso se exige que el nombre CONTENGA un token por paso (ajustable abajo)
// y se buscan los valores esperados entre TODOS los argumentos, sin asumir posiciones.
import { Address, Keypair, Networks, TransactionBuilder, scValToNative } from "@stellar/stellar-sdk";

export type PasoEscrow = "deploy" | "fund" | "completar" | "aprobar" | "liberar";

/** Fragmentos (minúsculas) que debe contener el nombre de la función invocada, por paso. Fácil de ajustar. */
export const TOKENS_FUNCION: Record<Exclude<PasoEscrow, "deploy">, string[]> = {
  fund: ["fund"],
  completar: ["milestone", "status"],
  aprobar: ["approve"],
  liberar: ["release"],
};

/** Ventana máxima (segundos) entre ahora y el maxTime de la transacción. */
export const VENTANA_MAX_SEG = 86400;
const ESCALA = BigInt(10000000); // 7 decimales (stroops)

/** Error de validación con mensaje apto para el usuario. */
export class ErrorXdr extends Error {}

export type OpcionesXdr = {
  paso: PasoEscrow;
  /** Wallet de la sesión: debe ser la fuente y firmar. */
  fuente: string;
  /** Contrato del escrow (C...). Obligatorio salvo en 'deploy'. */
  escrowId?: string;
  /** fund: monto esperado en stroops (monto USDC x 10^7). */
  montoStroops?: bigint;
  /** hitos: índice base 0 del hito. */
  indiceHito?: number;
  ahora?: Date;
};

export type ResultadoXdr = { hash: string; funcName: string; amountStroops?: bigint };

/** Monto USDC (número con hasta 7 decimales) -> stroops, sin aritmética flotante. */
export function montoAStroops(monto: unknown): bigint {
  if (typeof monto !== "number" || !Number.isFinite(monto) || monto <= 0 || Number(monto.toFixed(7)) !== monto) {
    throw new ErrorXdr("El monto debe ser mayor que cero y tener hasta 7 decimales.");
  }
  const [ent, dec = ""] = monto.toFixed(7).split(".");
  return BigInt(ent) * ESCALA + BigInt(dec.padEnd(7, "0"));
}

/** Stroops -> cadena numérica decimal exacta (sin ceros sobrantes). */
export function stroopsAMonto(s: bigint): string {
  const ent = s / ESCALA;
  const dec = (s % ESCALA).toString().padStart(7, "0").replace(/0+$/, "");
  return dec ? `${ent}.${dec}` : `${ent}`;
}

type Hallazgos = { enteros: bigint[]; montos: bigint[]; textos: string[]; direcciones: string[] };

const RE_DIRECCION = /^[GC][A-Z2-7]{55}$/;

// Recorre un valor nativo (scValToNative) buscando enteros, textos y direcciones.
function recorrer(v: unknown, h: Hallazgos, prof = 0): void {
  if (prof > 8 || v === null || v === undefined) return;
  if (typeof v === "bigint") { h.montos.push(v); h.enteros.push(v); return; }
  if (typeof v === "number") { if (Number.isInteger(v)) h.enteros.push(BigInt(v)); return; }
  if (typeof v === "string") {
    if (RE_DIRECCION.test(v)) h.direcciones.push(v); else h.textos.push(v);
    return;
  }
  if (Array.isArray(v)) { for (const x of v) recorrer(x, h, prof + 1); return; }
  if (typeof v === "object" && !(v instanceof Uint8Array)) {
    for (const x of Object.values(v as Record<string, unknown>)) recorrer(x, h, prof + 1);
  }
}

/**
 * Valida el XDR firmado. Lanza ErrorXdr (mensaje en español) si algo no cumple.
 * Devuelve el hash (hex), el nombre de la función y, en 'fund', el monto hallado en stroops.
 */
export function validarXdrEscrow(xdrB64: unknown, o: OpcionesXdr): ResultadoXdr {
  if (typeof xdrB64 !== "string" || xdrB64.length < 20 || xdrB64.length > 20000) throw new ErrorXdr("XDR inválido.");
  let tx;
  try {
    tx = TransactionBuilder.fromXDR(xdrB64, Networks.TESTNET);
  } catch {
    throw new ErrorXdr("XDR inválido.");
  }
  if ("innerTransaction" in tx) throw new ErrorXdr("No se aceptan transacciones envolventes.");
  if (tx.source !== o.fuente) throw new ErrorXdr("La transacción no pertenece a tu wallet.");

  const hash = tx.hash();
  let kp: Keypair;
  try { kp = Keypair.fromPublicKey(o.fuente); } catch { throw new ErrorXdr("Wallet no válida."); }
  const firmada = tx.signatures.some((s) => {
    try { return kp.verify(hash, Buffer.from(s.signature.value)); } catch { return false; }
  });
  if (!firmada) throw new ErrorXdr("La transacción no está firmada por tu wallet.");

  const ahoraSeg = Math.floor((o.ahora ?? new Date()).getTime() / 1000);
  const tb = tx.timeBounds;
  const maxT = tb ? Number(tb.maxTime) : 0;
  // Trustless Work puede devolver XDR sin maxTime (0 = sin límite): no se rechaza, la secuencia de la cuenta y el tx_hash único frenan el replay.
  if (tb && Number.isFinite(maxT) && maxT > 0) {
    if (maxT < ahoraSeg) throw new ErrorXdr("La transacción expiró; vuelve a prepararla.");
    if (maxT > ahoraSeg + VENTANA_MAX_SEG) throw new ErrorXdr("La vigencia de la transacción es demasiado larga.");
  }

  const falla = () => new ErrorXdr("Las operaciones de la transacción no son las esperadas.");
  if (tx.operations.length !== 1) throw falla();
  const op = tx.operations[0];
  if (op.type !== "invokeHostFunction") throw falla();
  if (op.source !== undefined && op.source !== o.fuente) throw falla();

  // stellar-sdk 17: unión etiquetada ({ type, invokeContract: { contractAddress, functionName, args } }).
  const fn = op.func as unknown as { type: string; invokeContract: { contractAddress: Parameters<typeof Address.fromScAddress>[0]; functionName: unknown; args: Parameters<typeof scValToNative>[0][] } };
  const esInvocacion = fn.type === "hostFunctionTypeInvokeContract";
  if (o.paso === "deploy") {
    return { hash: Buffer.from(hash).toString("hex"), funcName: esInvocacion ? String(fn.invokeContract.functionName) : fn.type };
  }
  if (!esInvocacion) throw falla();
  if (!o.escrowId) throw new ErrorXdr("Falta el contrato del escrow.");
  const inv = fn.invokeContract;
  let contrato: string;
  try { contrato = Address.fromScAddress(inv.contractAddress).toString(); } catch { throw falla(); }
  if (contrato !== o.escrowId) throw new ErrorXdr("La transacción no corresponde al escrow de esta campaña.");

  const funcName = String(inv.functionName);
  const nombre = funcName.toLowerCase();
  if (!TOKENS_FUNCION[o.paso].some((t) => nombre.includes(t))) throw new ErrorXdr("La función invocada no corresponde a esta operación.");

  const h: Hallazgos = { enteros: [], montos: [], textos: [], direcciones: [] };
  for (const a of inv.args) {
    let nativo: unknown;
    try { nativo = scValToNative(a); } catch { continue; }
    recorrer(nativo, h);
  }

  let amountStroops: bigint | undefined;
  if (o.paso === "fund") {
    if (o.montoStroops === undefined || o.montoStroops <= BigInt(0)) throw new ErrorXdr("Falta el monto esperado.");
    if (!h.montos.some((m) => m === o.montoStroops)) throw new ErrorXdr("El monto de la transacción no coincide con el indicado.");
    amountStroops = o.montoStroops;
    if (h.direcciones.length > 0 && !h.direcciones.includes(o.fuente)) {
      throw new ErrorXdr("La transacción no corresponde a tu wallet como aportante.");
    }
  } else {
    const numericos = [...h.enteros, ...h.textos.filter((t) => /^\d{1,9}$/.test(t)).map((t) => BigInt(t))];
    if (numericos.length > 0) {
      if (o.indiceHito === undefined || !Number.isInteger(o.indiceHito) || o.indiceHito < 0) throw falla();
      if (!numericos.includes(BigInt(o.indiceHito))) throw new ErrorXdr("La transacción no corresponde a este hito.");
    }
  }
  return { hash: Buffer.from(hash).toString("hex"), funcName, amountStroops };
}
