import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { aCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { movimientosSeguimiento } from "@/lib/dominio/transparencia";

// RS: descarga el seguimiento de donaciones (aportes confirmados y liberaciones) en CSV.
export async function GET() {
  await connection();
  await requireRole("rs");
  const filas = await movimientosSeguimiento(db());
  const csv = aCsv(
    ["fecha_utc", "campana", "organizacion", "tipo", "monto", "moneda", "estado", "hash_transaccion"],
    filas.map((f) => [f.fecha ? f.fecha.toISOString() : "", f.campana, f.organizacion, f.tipo, f.monto, f.moneda, f.estado, f.txHash]),
  );
  const dia = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="seguimiento-renova-${dia}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
