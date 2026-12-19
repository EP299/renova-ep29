// Lógica de dominio de cursos (RF-07..RF-11). Funciones puras sobre un ejecutor {query}.
type Consulta = { query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> };
// Si el ejecutor es un Pool (tiene connect), las transacciones usan una única conexión.
export type Ejecutor = Consulta & {
  connect?: () => Promise<Consulta & { release: () => void }>;
};

async function enTransaccion<T>(ex: Ejecutor, fn: (c: Consulta) => Promise<T>): Promise<T> {
  const cli = ex.connect ? await ex.connect() : null;
  const c: Consulta = cli ?? ex;
  try {
    await c.query("BEGIN");
    const r = await fn(c);
    await c.query("COMMIT");
    return r;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    cli?.release();
  }
}

export type Estado = "en_formacion" | "listo" | "habilitado" | "revocado";

export type CursoProgreso = {
  cursoId: string;
  nombre: string;
  orden: number;
  completado: boolean;
  fecha: string | null;
};

export type ProgresoGrupo = {
  grupoId: string;
  nombre: string;
  estado: Estado;
  cursos: CursoProgreso[];
  completados: number;
  total: number;
};

export type GrupoResumen = {
  grupoId: string;
  nombre: string;
  estado: Estado;
  completados: number;
  total: number;
};

export async function listarCursos(ex: Ejecutor) {
  const { rows } = await ex.query("SELECT id, nombre, orden FROM curso WHERE activo ORDER BY orden");
  return rows.map((r) => ({ id: String(r.id), nombre: String(r.nombre), orden: Number(r.orden) }));
}

export async function progresoDeGrupo(ex: Ejecutor, grupoId: string): Promise<ProgresoGrupo | null> {
  const g = await ex.query(
    "SELECT id, nombre_organizacion, estado_habilitacion FROM grupo WHERE id = $1",
    [grupoId],
  );
  if (!g.rows[0]) return null;
  const { rows } = await ex.query(
    `SELECT c.id, c.nombre, c.orden, COALESCE(p.completado, false) AS completado, p.fecha
       FROM curso c
       LEFT JOIN progreso_curso p ON p.curso_id = c.id AND p.grupo_id = $1
      WHERE c.activo
      ORDER BY c.orden`,
    [grupoId],
  );
  const cursos: CursoProgreso[] = rows.map((r) => ({
    cursoId: String(r.id),
    nombre: String(r.nombre),
    orden: Number(r.orden),
    completado: r.completado === true,
    fecha: r.fecha ? new Date(r.fecha as string | Date).toISOString() : null,
  }));
  return {
    grupoId: String(g.rows[0].id),
    nombre: String(g.rows[0].nombre_organizacion),
    estado: g.rows[0].estado_habilitacion as Estado,
    cursos,
    completados: cursos.filter((c) => c.completado).length,
    total: cursos.length,
  };
}

export async function listarGruposConProgreso(ex: Ejecutor): Promise<GrupoResumen[]> {
  const { rows } = await ex.query(
    `SELECT g.id, g.nombre_organizacion, g.estado_habilitacion,
            (SELECT count(*) FROM curso c WHERE c.activo)::int AS total,
            (SELECT count(*) FROM progreso_curso p JOIN curso c ON c.id = p.curso_id
              WHERE p.grupo_id = g.id AND p.completado AND c.activo)::int AS completados
       FROM grupo g
      ORDER BY g.nombre_organizacion`,
  );
  return rows.map((r) => ({
    grupoId: String(r.id),
    nombre: String(r.nombre_organizacion),
    estado: r.estado_habilitacion as Estado,
    completados: Number(r.completados),
    total: Number(r.total),
  }));
}

export type ResultadoMarcado = { ok: true; progreso: ProgresoGrupo; estadoAnterior: Estado } | { ok: false; error: string };

export async function marcarCurso(
  ex: Ejecutor,
  grupoId: string,
  cursoId: string,
  rsUsuarioId: string,
  completado: boolean,
): Promise<ResultadoMarcado> {
  return enTransaccion(ex, async (tx) => {
    const g = await tx.query("SELECT estado_habilitacion FROM grupo WHERE id = $1 FOR UPDATE", [grupoId]);
    if (!g.rows[0]) return { ok: false, error: "El grupo no existe." } as ResultadoMarcado;
    const c = await tx.query("SELECT id, nombre FROM curso WHERE id = $1 AND activo", [cursoId]);
    if (!c.rows[0]) return { ok: false, error: "El curso no existe o no está activo." } as ResultadoMarcado;
    const estadoAnterior = g.rows[0].estado_habilitacion as Estado;

    await tx.query(
      `INSERT INTO progreso_curso (grupo_id, curso_id, completado, fecha, marcado_por)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (grupo_id, curso_id)
       DO UPDATE SET completado = EXCLUDED.completado, fecha = EXCLUDED.fecha, marcado_por = EXCLUDED.marcado_por`,
      [grupoId, cursoId, completado, completado ? new Date().toISOString() : null, rsUsuarioId],
    );
    await tx.query(
      "INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id) VALUES ($1, $2, 'grupo', $3)",
      [rsUsuarioId, `${completado ? "marcar_curso" : "desmarcar_curso"}:${String(c.rows[0].nombre)}`, grupoId],
    );

    const p = await progresoDeGrupo(tx, grupoId);
    if (!p) return { ok: false, error: "El grupo no existe." } as ResultadoMarcado;
    // Nunca se tocan grupos 'habilitado' ni 'revocado'.
    if (p.estado === "en_formacion" && p.total > 0 && p.completados === p.total) {
      await tx.query("UPDATE grupo SET estado_habilitacion = 'listo' WHERE id = $1 AND estado_habilitacion = 'en_formacion'", [grupoId]);
      p.estado = "listo";
    } else if (p.estado === "listo" && p.completados < p.total) {
      await tx.query("UPDATE grupo SET estado_habilitacion = 'en_formacion' WHERE id = $1 AND estado_habilitacion = 'listo'", [grupoId]);
      p.estado = "en_formacion";
    }
    return { ok: true, progreso: p, estadoAnterior } as ResultadoMarcado;
  });
}

// Recalcula el estado de todos los grupos en_formacion/listo con las reglas de marcarCurso.
export async function recalcularTodos(ex: Consulta): Promise<void> {
  const total = "(SELECT count(*) FROM curso c WHERE c.activo)";
  const hechos = `(SELECT count(*) FROM progreso_curso p JOIN curso c ON c.id = p.curso_id
                    WHERE p.grupo_id = grupo.id AND p.completado AND c.activo)`;
  await ex.query(
    `UPDATE grupo SET estado_habilitacion = 'listo'
      WHERE estado_habilitacion = 'en_formacion' AND ${total} > 0 AND ${hechos} = ${total}`,
  );
  await ex.query(
    `UPDATE grupo SET estado_habilitacion = 'en_formacion'
      WHERE estado_habilitacion = 'listo' AND (${total} = 0 OR ${hechos} < ${total})`,
  );
}

export async function contarListos(ex: Consulta): Promise<number> {
  const { rows } = await ex.query("SELECT count(*)::int AS n FROM grupo WHERE estado_habilitacion = 'listo'");
  return Number(rows[0]?.n ?? 0);
}

export type EntradaHistorial = { id: string; fecha: string; accion: string; usuario: string | null };

export async function historialGrupo(ex: Consulta, grupoId: string, limite = 10): Promise<EntradaHistorial[]> {
  const { rows } = await ex.query(
    `SELECT a.id, a.fecha, a.accion, u.nombre AS usuario
       FROM auditoria a LEFT JOIN usuario u ON u.id = a.usuario_id
      WHERE a.entidad = 'grupo' AND a.entidad_id = $1 AND a.accion LIKE '%marcar_curso:%'
      ORDER BY a.fecha DESC, a.id LIMIT $2`,
    [grupoId, limite],
  );
  return rows.map((r) => ({
    id: String(r.id),
    fecha: new Date(r.fecha as string | Date).toISOString(),
    accion: String(r.accion),
    usuario: r.usuario ? String(r.usuario) : null,
  }));
}

// ---- Catálogo de cursos (RF-06, admin). Nunca se borra: solo se desactiva. ----
export type CursoCatalogo = { id: string; nombre: string; orden: number; activo: boolean };
export type ResultadoCatalogo = { ok: true } | { ok: false; error: string };

export async function listarCatalogo(ex: Consulta): Promise<CursoCatalogo[]> {
  const { rows } = await ex.query("SELECT id, nombre, orden, activo FROM curso ORDER BY orden, nombre");
  return rows.map((r) => ({ id: String(r.id), nombre: String(r.nombre), orden: Number(r.orden), activo: r.activo === true }));
}

function validarNombre(nombre: string): string | null {
  const n = nombre.trim();
  if (n.length < 3 || n.length > 80) return "El nombre debe tener entre 3 y 80 caracteres.";
  return null;
}

async function nombreEnUso(tx: Consulta, nombre: string, excepto?: string): Promise<boolean> {
  const { rows } = await tx.query(
    "SELECT 1 FROM curso WHERE lower(nombre) = lower($1) AND ($2::uuid IS NULL OR id <> $2::uuid)",
    [nombre, excepto ?? null],
  );
  return rows.length > 0;
}

const auditar = (tx: Consulta, actorId: string, accion: string, cursoId: string) =>
  tx.query("INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id) VALUES ($1, $2, 'curso', $3)", [actorId, accion, cursoId]);

export async function crearCurso(ex: Ejecutor, actorId: string, nombre: string): Promise<ResultadoCatalogo> {
  const err = validarNombre(nombre);
  if (err) return { ok: false, error: err };
  const n = nombre.trim();
  return enTransaccion(ex, async (tx) => {
    if (await nombreEnUso(tx, n)) return { ok: false, error: "Ya existe un curso con ese nombre." } as ResultadoCatalogo;
    const { rows } = await tx.query(
      "INSERT INTO curso (nombre, orden) VALUES ($1, COALESCE((SELECT max(orden) FROM curso), 0) + 1) RETURNING id",
      [n],
    );
    await auditar(tx, actorId, `crear_curso:${n}`, String(rows[0].id));
    await recalcularTodos(tx);
    return { ok: true } as ResultadoCatalogo;
  });
}

export async function renombrarCurso(ex: Ejecutor, actorId: string, cursoId: string, nombre: string): Promise<ResultadoCatalogo> {
  const err = validarNombre(nombre);
  if (err) return { ok: false, error: err };
  const n = nombre.trim();
  return enTransaccion(ex, async (tx) => {
    const c = await tx.query("SELECT nombre FROM curso WHERE id = $1 FOR UPDATE", [cursoId]);
    if (!c.rows[0]) return { ok: false, error: "El curso no existe." } as ResultadoCatalogo;
    if (c.rows[0].nombre === n) return { ok: true } as ResultadoCatalogo;
    if (await nombreEnUso(tx, n, cursoId)) return { ok: false, error: "Ya existe un curso con ese nombre." } as ResultadoCatalogo;
    await tx.query("UPDATE curso SET nombre = $2 WHERE id = $1", [cursoId, n]);
    await auditar(tx, actorId, `renombrar_curso:${String(c.rows[0].nombre)}->${n}`, cursoId);
    return { ok: true } as ResultadoCatalogo;
  });
}

export async function cambiarActivoCurso(ex: Ejecutor, actorId: string, cursoId: string, activo: boolean): Promise<ResultadoCatalogo> {
  return enTransaccion(ex, async (tx) => {
    const c = await tx.query("SELECT nombre, activo FROM curso WHERE id = $1 FOR UPDATE", [cursoId]);
    if (!c.rows[0]) return { ok: false, error: "El curso no existe." } as ResultadoCatalogo;
    if (c.rows[0].activo === activo) return { ok: true } as ResultadoCatalogo;
    await tx.query("UPDATE curso SET activo = $2 WHERE id = $1", [cursoId, activo]);
    await auditar(tx, actorId, `${activo ? "activar_curso" : "desactivar_curso"}:${String(c.rows[0].nombre)}`, cursoId);
    await recalcularTodos(tx);
    return { ok: true } as ResultadoCatalogo;
  });
}

export async function grupoDeUsuario(ex: Ejecutor, usuarioId: string): Promise<string | null> {
  const { rows } = await ex.query("SELECT id FROM grupo WHERE usuario_id = $1", [usuarioId]);
  return rows[0] ? String(rows[0].id) : null;
}

export const ETIQUETA_ESTADO: Record<Estado, string> = {
  en_formacion: "En formación",
  listo: "Listo para habilitación",
  habilitado: "Habilitado",
  revocado: "Revocado",
};
