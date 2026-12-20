import { verifyChallenge } from "@/lib/auth/challenge";
import { consumirNonce, crearSesion, guardarRegistro } from "@/lib/auth/session";
import { ipDe, marcarNonceUsado, permitirPeticion, solicitudPostValida } from "@/lib/auth/seguridad";
import { db } from "@/lib/db";
import { ROLES, type Rol } from "@/lib/roles";

const fallo = () => Response.json({ error: "No se pudo verificar la firma." }, { status: 401 });

export async function POST(request: Request) {
  if (!solicitudPostValida(request.headers)) return Response.json({ error: "Solicitud no válida." }, { status: 400 });
  const permitido = await permitirPeticion(db(), `verify:${ipDe(request.headers)}`, 20, 60).catch((e) => {
    console.error("[limite] verify:", e instanceof Error ? e.message : e);
    return true;
  });
  if (!permitido) return Response.json({ error: "Demasiados intentos. Espera un minuto." }, { status: 429, headers: { "Retry-After": "60" } });
  // El nonce se consume siempre (un solo uso), sea válida o no la firma.
  const pendiente = await consumirNonce();
  let xdr: unknown;
  try {
    ({ xdr } = await request.json());
  } catch {
    return fallo();
  }
  if (!pendiente || typeof xdr !== "string" || !verifyChallenge(xdr, pendiente.wallet, pendiente.nonce)) {
    return fallo();
  }

  // Un desafío ya usado no vale aunque alguien conserve la cookie y la firma (replay).
  if (!(await marcarNonceUsado(db(), pendiente.nonce))) return fallo();

  const r = await db().query<{ id: string; rol: Rol; activo: boolean }>(
    "SELECT id, rol, activo FROM usuario WHERE wallet = $1",
    [pendiente.wallet],
  );
  const u = r.rows[0];
  if (!u) {
    await guardarRegistro(pendiente.wallet);
    return Response.json({ registro: true });
  }
  if (!u.activo) return fallo();
  await crearSesion({ id: u.id, rol: u.rol, wallet: pendiente.wallet });
  return Response.json({ ok: true, destino: ROLES[u.rol].path });
}
