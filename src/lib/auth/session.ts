// Sesión y guardas de rol (servidor). RNF-05: los permisos se validan aquí, no solo en la interfaz.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { ROLES, type Rol } from "@/lib/roles";
import { signToken, verifyToken } from "./jwt";
import { revocarSesiones } from "./seguridad";

export const COOKIE_SESION = "renova_session";
export const COOKIE_NONCE = "renova_nonce";
export const COOKIE_REGISTRO = "renova_reg";
const SIETE_DIAS = 7 * 24 * 60 * 60;

export type Sesion = { id: string; rol: Rol; wallet: string; /** versión de sesión con la que se emitió el token */ ver: number };
export type Usuario = Sesion & { nombre: string };

const opciones = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});

const esRol = (r: unknown): r is Rol => typeof r === "string" && r in ROLES;

export async function crearSesion(u: { id: string; rol: Rol; wallet: string }): Promise<void> {
  const v = await db().query<{ token_version: number }>("SELECT token_version FROM usuario WHERE id = $1", [u.id]);
  const ver = v.rows[0]?.token_version ?? 0;
  const token = await signToken({ sub: u.id, rol: u.rol, wallet: u.wallet, ver }, process.env.AUTH_SECRET, "session", "7d");
  (await cookies()).set(COOKIE_SESION, token, opciones(SIETE_DIAS));
}

/** Borra la cookie e invalida los tokens ya emitidos del usuario (si se los robaron, dejan de valer). */
export async function cerrarSesion(): Promise<void> {
  const s = await getSession();
  if (s) await revocarSesiones(db(), s.id).catch((e) => console.error("[logout] no se pudo revocar:", e instanceof Error ? e.message : e));
  (await cookies()).delete(COOKIE_SESION);
}

/** Cookie corta firmada: el desafío pendiente de la wallet. */
export async function guardarNonce(wallet: string, nonce: string): Promise<void> {
  const token = await signToken({ wallet, nonce }, process.env.AUTH_SECRET, "nonce", "5m");
  (await cookies()).set(COOKIE_NONCE, token, opciones(300));
}

export async function consumirNonce(): Promise<{ wallet: string; nonce: string } | null> {
  const jar = await cookies();
  const p = await verifyToken(jar.get(COOKIE_NONCE)?.value, process.env.AUTH_SECRET, "nonce");
  jar.delete(COOKIE_NONCE); // un solo uso
  return p && typeof p.wallet === "string" && typeof p.nonce === "string" ? { wallet: p.wallet, nonce: p.nonce } : null;
}

/** Prueba de propiedad de la wallet para completar /registro (15 min). */
export async function guardarRegistro(wallet: string): Promise<void> {
  const token = await signToken({ wallet }, process.env.AUTH_SECRET, "registro", "15m");
  (await cookies()).set(COOKIE_REGISTRO, token, opciones(900));
}

export async function leerRegistro(): Promise<string | null> {
  const p = await verifyToken((await cookies()).get(COOKIE_REGISTRO)?.value, process.env.AUTH_SECRET, "registro");
  return p && typeof p.wallet === "string" ? p.wallet : null;
}

export async function borrarRegistro(): Promise<void> {
  (await cookies()).delete(COOKIE_REGISTRO);
}

/** Lee la sesión desde la cookie (solo JWT, sin BD). */
export async function getSession(): Promise<Sesion | null> {
  const p = await verifyToken((await cookies()).get(COOKIE_SESION)?.value, process.env.AUTH_SECRET, "session");
  if (!p || typeof p.sub !== "string" || typeof p.wallet !== "string" || !esRol(p.rol)) return null;
  // Los tokens anteriores a esta versión no traen `ver`: cuentan como 0.
  return { id: p.sub, rol: p.rol, wallet: p.wallet, ver: typeof p.ver === "number" ? p.ver : 0 };
}

/** Sesión + comprobación en BD de que el usuario sigue activo. null si no hay sesión válida. */
export async function getUsuario(): Promise<Usuario | null> {
  const s = await getSession();
  if (!s) return null;
  const r = await db().query<{ nombre: string; rol: Rol }>(
    "SELECT nombre, rol FROM usuario WHERE id = $1 AND wallet = $2 AND activo = true AND token_version = $3",
    [s.id, s.wallet, s.ver],
  );
  const fila = r.rows[0];
  // El rol se toma de la BD, no del token, por si cambió.
  return fila ? { ...s, rol: fila.rol, nombre: fila.nombre } : null;
}

export async function requireSession(): Promise<Usuario> {
  const u = await getUsuario();
  if (!u) redirect("/ingresar");
  return u;
}

/** admin pasa siempre (admin ⊇ rs). Si el rol no coincide, vuelve a su propia sección. */
export async function requireRole(...roles: Rol[]): Promise<Usuario> {
  const u = await requireSession();
  if (u.rol !== "admin" && !roles.includes(u.rol)) redirect(ROLES[u.rol].path);
  return u;
}
