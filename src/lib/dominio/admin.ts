// Dominio del panel de administración (RF-01): usuarios, roles y auditoría.
// Funciones puras que reciben un ejecutor {query(sql, params)} para poder probarlas con PGlite.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Ejecutor = { query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, any>[] }> };

export const ROLES = ["grupo", "donador", "rs", "admin"] as const;
export type RolAdmin = (typeof ROLES)[number];
export const ETIQUETA_ROL: Record<RolAdmin, string> = {
  grupo: "Grupo",
  donador: "Donador",
  rs: "RS",
  admin: "Administrador",
};

export type UsuarioAdmin = {
  id: string;
  nombre: string;
  rol: RolAdmin;
  wallet: string;
  activo: boolean;
  creadoEn: Date | string;
};
export type FilaAuditoria = {
  id: string;
  fecha: Date | string;
  accion: string;
  entidad: string;
  entidadId: string | null;
  usuarioNombre: string | null;
};
export type Resultado = { ok: true } | { ok: false; error: string };

export function acortarWallet(w: string): string {
  return w.length > 12 ? `${w.slice(0, 6)}…${w.slice(-6)}` : w;
}

export async function listarUsuarios(ex: Ejecutor): Promise<UsuarioAdmin[]> {
  const r = await ex.query(
    "SELECT id, nombre, rol, wallet, activo, creado_en FROM usuario ORDER BY creado_en DESC, nombre",
  );
  return r.rows.map((x) => ({
    id: x.id, nombre: x.nombre, rol: x.rol, wallet: x.wallet, activo: x.activo, creadoEn: x.creado_en,
  }));
}

/** Entidades que solo ve el administrador (cambios de roles de usuarios y parámetros); RS ve el resto (aprobaciones). */
export const ENTIDADES_SOLO_ADMIN = ["usuario", "parametro"];

export async function listarAuditoria(
  ex: Ejecutor, limite = 100, o: { excluirEntidades?: string[] } = {},
): Promise<FilaAuditoria[]> {
  const r = await ex.query(
    `SELECT a.id, a.fecha, a.accion, a.entidad, a.entidad_id, u.nombre AS usuario_nombre
       FROM auditoria a LEFT JOIN usuario u ON u.id = a.usuario_id
      WHERE NOT (a.entidad = ANY($2::text[]))
      ORDER BY a.fecha DESC, a.id LIMIT $1`,
    [limite, o.excluirEntidades ?? []],
  );
  return r.rows.map((x) => ({
    id: x.id, fecha: x.fecha, accion: x.accion, entidad: x.entidad, entidadId: x.entidad_id,
    usuarioNombre: x.usuario_nombre,
  }));
}

async function enTransaccion(ex: Ejecutor, fn: () => Promise<Resultado>): Promise<Resultado> {
  await ex.query("BEGIN");
  try {
    const r = await fn();
    await ex.query(r.ok ? "COMMIT" : "ROLLBACK");
    return r;
  } catch (e) {
    await ex.query("ROLLBACK");
    throw e;
  }
}

// ¿Quedaría al menos otro administrador activo además de este usuario?
async function hayOtroAdminActivo(ex: Ejecutor, usuarioId: string): Promise<boolean> {
  const r = await ex.query(
    "SELECT count(*)::int AS n FROM usuario WHERE rol = 'admin' AND activo AND id <> $1",
    [usuarioId],
  );
  return r.rows[0].n > 0;
}

export async function cambiarActivo(
  ex: Ejecutor, actorId: string, usuarioId: string, activo: boolean,
): Promise<Resultado> {
  return enTransaccion(ex, async () => {
    const r = await ex.query("SELECT rol, activo FROM usuario WHERE id = $1 FOR UPDATE", [usuarioId]);
    const u = r.rows[0];
    if (!u) return { ok: false, error: "Usuario no encontrado." };
    if (u.activo === activo) return { ok: true };
    if (!activo) {
      if (usuarioId === actorId) return { ok: false, error: "No puedes desactivar tu propia cuenta." };
      if (u.rol === "admin" && !(await hayOtroAdminActivo(ex, usuarioId))) {
        return { ok: false, error: "No se puede desactivar al último administrador activo." };
      }
    }
    await ex.query("UPDATE usuario SET activo = $2 WHERE id = $1", [usuarioId, activo]);
    await ex.query(
      "INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id) VALUES ($1, $2, 'usuario', $3)",
      [actorId, activo ? "activar_usuario" : "desactivar_usuario", usuarioId],
    );
    return { ok: true };
  });
}

// La tabla auditoria no tiene columna de detalle: el cambio (rol anterior -> nuevo) va en `accion`.
export async function cambiarRol(
  ex: Ejecutor, actorId: string, usuarioId: string, rol: string,
): Promise<Resultado> {
  if (!(ROLES as readonly string[]).includes(rol)) return { ok: false, error: "Rol no válido." };
  return enTransaccion(ex, async () => {
    const r = await ex.query("SELECT rol, activo FROM usuario WHERE id = $1 FOR UPDATE", [usuarioId]);
    const u = r.rows[0];
    if (!u) return { ok: false, error: "Usuario no encontrado." };
    if (u.rol === rol) return { ok: true };
    if (u.rol === "admin" && u.activo && !(await hayOtroAdminActivo(ex, usuarioId))) {
      return { ok: false, error: "No se puede quitar el rol al último administrador activo." };
    }
    await ex.query("UPDATE usuario SET rol = $2 WHERE id = $1", [usuarioId, rol]);
    await ex.query(
      "INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id) VALUES ($1, $2, 'usuario', $3)",
      [actorId, `cambiar_rol:${u.rol}->${rol}`, usuarioId],
    );
    return { ok: true };
  });
}
