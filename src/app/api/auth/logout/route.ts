import { cerrarSesion } from "@/lib/auth/session";
import { solicitudPostValida } from "@/lib/auth/seguridad";

export async function POST(request: Request) {
  if (!solicitudPostValida(request.headers, { json: false })) return Response.json({ error: "Solicitud no válida." }, { status: 400 });
  await cerrarSesion();
  return Response.json({ ok: true });
}
