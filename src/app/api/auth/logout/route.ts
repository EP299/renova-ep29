import { cerrarSesion } from "@/lib/auth/session";

export async function POST() {
  await cerrarSesion();
  return Response.json({ ok: true });
}
