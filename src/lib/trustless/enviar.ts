// Envío idempotente de un XDR firmado a Trustless Work, con verificación en Horizon.
import { TrustlessError, sendSignedTransaction } from "./client";
import { estadoTransaccion } from "./horizon";

/** Respuestas genéricas y utilidades comunes a las rutas de aportes y escrow. */
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const esUUID = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const MSG_GENERICO = "No se pudo completar la operación con Trustless Work. Intenta de nuevo.";

/** Registra el error real en el servidor (sin llaves) y devuelve la respuesta genérica al cliente. */
export function respuestaGenerica(contexto: string, e: unknown, status = 502): Response {
  console.error(`[${contexto}]`, e instanceof Error ? `${e.name}: ${e instanceof TrustlessError ? e.detalle : e.message}` : e);
  return Response.json({ error: MSG_GENERICO }, { status });
}

/**
 * Errores 4xx conocidos de fund-escrow que el donante puede resolver. Devuelve un texto fijo (nunca el
 * detalle del proveedor) o null si no se reconoce.
 */
export function mensajeFondeo(e: unknown): string | null {
  if (!(e instanceof TrustlessError) || e.status !== 400) return null;
  const d = e.detalle;
  if (/insufficient funds|insufficient balance|trustline|underfunded|op_no_trust/i.test(d)) {
    return "Tu wallet no tiene USDC suficiente en testnet o no tiene la trustline USDC activada. Añade la trustline, consigue USDC de prueba en faucet.circle.com (red Stellar) y vuelve a intentarlo.";
  }
  if (/account.*(not found|does not exist)|op_no_destination|no account/i.test(d)) {
    return "Tu wallet aún no existe en la red de prueba. Fondéala con XLM de prueba (friendbot) y vuelve a intentarlo.";
  }
  return null;
}

export type ResultadoEnvio = "enviada" | "rechazada" | "incierta";

const DUPLICADA = /duplicate|already|exist|ya (fue|se)/i;

/**
 * Envía el XDR firmado. Si el envío falla, consulta Horizon: si el hash ya tuvo éxito cuenta como enviada
 * (reintento tras un corte); 'rechazada' solo si la red o la API lo rechazaron de forma definitiva;
 * 'incierta' si no se sabe (puede haber llegado a la red).
 */
export async function enviarFirmada(signedXdr: string, hash: string): Promise<ResultadoEnvio> {
  try {
    const r = await sendSignedTransaction(signedXdr);
    if (/fail|error/i.test(String(r?.status ?? ""))) {
      console.error("[enviar] la red rechazó la transacción:", String(r?.message ?? "").slice(0, 300));
      return (await estadoTransaccion(hash)) === "exitosa" ? "enviada" : "rechazada";
    }
    return "enviada";
  } catch (e) {
    const est = await estadoTransaccion(hash);
    if (est === "exitosa") return "enviada";
    if (est === "fallida") return "rechazada";
    const detalle = e instanceof TrustlessError ? e.detalle : "";
    const st = e instanceof TrustlessError ? e.status : undefined;
    const definitivo = st !== undefined && st >= 400 && st < 500 && st !== 408 && st !== 429 && !DUPLICADA.test(detalle);
    if (!(e instanceof TrustlessError)) console.error("[enviar]", e);
    return definitivo ? "rechazada" : "incierta";
  }
}
