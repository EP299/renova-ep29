import { NextResponse } from "next/server";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import { cambiarEstado, ErrorDominio, publicarCampana, type Estado } from "@/lib/dominio/campanas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// RS: rechazar con observaciones, descartar con motivo, o publicar una campaña aprobada. La aprobación va por /api/escrow/crear (crea el escrow).
export async function POST(req: Request) {
  await connection();
  const u = await requireRole("rs");
  let b: { id?: string; estado?: string; comentario?: string; plazo?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 }); }
  if (typeof b.id !== "string" || !UUID.test(b.id) || !["rechazada", "descartada", "publicada"].includes(b.estado ?? ""))
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  try {
    if (b.estado === "publicada") {
      if (typeof b.plazo !== "string" || !b.plazo) return NextResponse.json({ error: "Indica el plazo de financiación." }, { status: 400 });
      // Un valor sin zona horaria (date/datetime-local) se interpreta al final del día en hora de Colombia (UTC-5).
      const txt = b.plazo.length <= 10 ? `${b.plazo}T23:59:00-05:00` : /[zZ]|[+-]\d\d:\d\d$/.test(b.plazo) ? b.plazo : `${b.plazo}-05:00`;
      await conConexion((c) => publicarCampana(c, b.id!, u.id, new Date(txt)));
    } else {
      await conConexion((c) => cambiarEstado(c, b.id!, b.estado as Estado, "rs", u.id, typeof b.comentario === "string" ? b.comentario : undefined));
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ErrorDominio) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Error interno." }, { status: 500 });
  }
}
