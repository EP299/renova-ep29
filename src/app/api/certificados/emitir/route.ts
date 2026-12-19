import { NextResponse, connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import { ErrorCertificado, emitirCertificado } from "@/lib/dominio/certificados";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// RS: emite el certificado de un aporte confirmado.
export async function POST(req: Request) {
  await connection();
  const u = await requireRole("rs");
  let b: { aporteId?: unknown };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 }); }
  if (typeof b.aporteId !== "string" || !UUID.test(b.aporteId))
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  const aporteId = b.aporteId;
  try {
    await conConexion((c) => emitirCertificado(c, aporteId, u.id));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ErrorCertificado) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Error interno." }, { status: 500 });
  }
}
