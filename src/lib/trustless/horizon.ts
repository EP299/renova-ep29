// Consulta pública a Horizon (testnet) para saber si una transacción ya quedó en la red.
import { HORIZON_URL } from "@/lib/stellar/sello";

export type EstadoTx = "exitosa" | "fallida" | "no_encontrada" | "desconocido";

/** GET {horizon}/transactions/{hash}: 200+successful -> exitosa; 200 sin éxito -> fallida; 404 -> no_encontrada. */
export async function estadoTransaccion(hash: string): Promise<EstadoTx> {
  if (!/^[0-9a-f]{64}$/i.test(hash)) return "desconocido";
  try {
    const res = await fetch(`${HORIZON_URL}/transactions/${hash}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (res.status === 404) return "no_encontrada";
    if (!res.ok) return "desconocido";
    const j = (await res.json().catch(() => null)) as { successful?: unknown } | null;
    return j?.successful === true ? "exitosa" : "fallida";
  } catch (e) {
    console.error("[horizon] no se pudo consultar la transacción:", e instanceof Error ? e.message : String(e));
    return "desconocido";
  }
}
