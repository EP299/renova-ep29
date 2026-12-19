import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";

// Comprobación de la llave de Trustless Work. Solo admin/RS. Nunca devuelve la llave.
export async function GET() {
  await connection();
  await requireRole("rs");
  const url = (process.env.TRUSTLESS_API_URL ?? "").replace(/\/$/, "");
  const key = process.env.TRUSTLESS_API_KEY ?? "";
  if (!url || !key) {
    return Response.json({ ok: false, motivo: "Faltan TRUSTLESS_API_URL o TRUSTLESS_API_KEY", url: Boolean(url), key: Boolean(key) });
  }
  try {
    const dummy = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    const res = await fetch(`${url}/helper/get-escrow-by-contract-ids?contractIds=${dummy}&validateOnChain=false`, {
      headers: { "x-api-key": key },
      signal: AbortSignal.timeout(10000),
    });
    const autenticada = res.status !== 401 && res.status !== 403;
    return Response.json({ ok: autenticada, estado_http: res.status, url, longitud_llave: key.length });
  } catch {
    return Response.json({ ok: false, motivo: "No se pudo conectar con la API de Trustless Work", url });
  }
}
