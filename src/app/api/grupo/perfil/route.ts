import { NextResponse, connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import { ErrorDominio, guardarTextosPerfil } from "@/lib/dominio/imagenes";

// Grupo: guarda el motivo y las actividades de su perfil público.
export async function POST(req: Request) {
  await connection();
  const u = await requireRole("grupo");
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 }); }
  try {
    await conConexion((c) => guardarTextosPerfil(c, u.id, b.motivo, b.actividades));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ErrorDominio) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Error interno." }, { status: 500 });
  }
}
