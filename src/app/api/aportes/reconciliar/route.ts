import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import { reconciliarPendientes } from "@/lib/dominio/donaciones";
import { estadoTransaccion } from "@/lib/trustless/horizon";
import { respuestaGenerica } from "@/lib/trustless/enviar";

// RS/admin: reconcilia aportes 'pendiente' (>2 min) con Horizon. Idempotente; puede llamarse a mano o por un cron.
export async function POST() {
  await connection();
  await requireRole("rs");
  try {
    const r = await conConexion((e) => reconciliarPendientes(e, estadoTransaccion));
    return Response.json({ ok: true, ...r });
  } catch (e) {
    return respuestaGenerica("aportes/reconciliar", e, 500);
  }
}
