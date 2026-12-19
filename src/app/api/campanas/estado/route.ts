import { NextResponse } from "next/server";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import { cambiarEstado, ErrorDominio, type Estado } from "@/lib/dominio/campanas";

// RS: aprobar, devolver (corregida) o rechazar una campaña en revisión.
export async function POST(req: Request) {
  await connection();
  const u = await requireRole("rs");
  let b: { id?: string; estado?: string; comentario?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 }); }
  if (typeof b.id !== "string" || !["aprobada", "corregida", "rechazada"].includes(b.estado ?? ""))
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  try {
    await conConexion((c) => cambiarEstado(c, b.id!, b.estado as Estado, "rs", u.id, typeof b.comentario === "string" ? b.comentario : undefined));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ErrorDominio) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Error interno." }, { status: 500 });
  }
}
