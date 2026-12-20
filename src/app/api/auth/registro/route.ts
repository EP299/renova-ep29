import { borrarRegistro, crearSesion, leerRegistro } from "@/lib/auth/session";
import { ipDe, permitirPeticion, solicitudPostValida } from "@/lib/auth/seguridad";
import { db } from "@/lib/db";
import { ROLES } from "@/lib/roles";

const invalido = (m: string) => Response.json({ error: m }, { status: 400 });

export async function POST(request: Request) {
  if (!solicitudPostValida(request.headers)) return invalido("Solicitud no válida.");
  const permitido = await permitirPeticion(db(), `registro:${ipDe(request.headers)}`, 10, 60).catch((e) => {
    console.error("[limite] registro:", e instanceof Error ? e.message : e);
    return true;
  });
  if (!permitido) return Response.json({ error: "Demasiados intentos. Espera un minuto." }, { status: 429, headers: { "Retry-After": "60" } });
  // La wallet sale de la cookie firmada, nunca del cliente.
  const wallet = await leerRegistro();
  if (!wallet) return Response.json({ error: "Vuelve a conectar tu wallet." }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return invalido("Solicitud no válida.");
  }
  const rol = body.rol;
  if (rol !== "grupo" && rol !== "donador") return invalido("Rol no permitido.");
  const nombre = typeof body.nombre === "string" ? body.nombre.trim() : "";
  const contacto = typeof body.contacto === "string" ? body.contacto.trim() : "";
  if (nombre.length < 2 || nombre.length > 120) return invalido("El nombre debe tener entre 2 y 120 caracteres.");
  if (contacto.length < 3 || contacto.length > 200) return invalido("El contacto debe tener entre 3 y 200 caracteres.");

  const client = await db().connect();
  try {
    await client.query("BEGIN");
    const u = await client.query<{ id: string }>(
      "INSERT INTO usuario (rol, wallet, nombre, contacto) VALUES ($1, $2, $3, $4) RETURNING id",
      [rol, wallet, nombre, contacto],
    );
    const id = u.rows[0].id;
    if (rol === "grupo") {
      await client.query("INSERT INTO grupo (usuario_id, nombre_organizacion) VALUES ($1, $2)", [id, nombre]);
    } else {
      await client.query("INSERT INTO donador (usuario_id, nombre_o_razon_social) VALUES ($1, $2)", [id, nombre]);
    }
    await client.query("COMMIT");
    await borrarRegistro();
    await crearSesion({ id, rol, wallet });
    return Response.json({ ok: true, destino: ROLES[rol].path });
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    if ((e as { code?: string }).code === "23505") {
      return Response.json({ error: "Esta wallet ya está registrada." }, { status: 409 });
    }
    return Response.json({ error: "No se pudo completar el registro." }, { status: 500 });
  } finally {
    client.release();
  }
}
