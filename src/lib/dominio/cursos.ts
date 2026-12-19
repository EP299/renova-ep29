// Lógica de dominio de cursos (RF-07..RF-11). Funciones puras sobre un ejecutor {query}.
export type Ejecutor = {
  query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
};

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
  const g = await ex.query("SELECT estado_habilitacion FROM grupo WHERE id = $1", [grupoId]);
  if (!g.rows[0]) return { ok: false, error: "El grupo no existe." };
  const c = await ex.query("SELECT id FROM curso WHERE id = $1 AND activo", [cursoId]);
  if (!c.rows[0]) return { ok: false, error: "El curso no existe o no está activo." };
  const estadoAnterior = g.rows[0].estado_habilitacion as Estado;

  await ex.query(
    `INSERT INTO progreso_curso (grupo_id, curso_id, completado, fecha, marcado_por)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (grupo_id, curso_id)
     DO UPDATE SET completado = EXCLUDED.completado, fecha = EXCLUDED.fecha, marcado_por = EXCLUDED.marcado_por`,
    [grupoId, cursoId, completado, completado ? new Date().toISOString() : null, rsUsuarioId],
  );

  const p = await progresoDeGrupo(ex, grupoId);
  if (!p) return { ok: false, error: "El grupo no existe." };
  // Nunca se tocan grupos 'habilitado' ni 'revocado'.
  if (p.estado === "en_formacion" && p.total > 0 && p.completados === p.total) {
    await ex.query("UPDATE grupo SET estado_habilitacion = 'listo' WHERE id = $1 AND estado_habilitacion = 'en_formacion'", [grupoId]);
    p.estado = "listo";
  } else if (p.estado === "listo" && p.completados < p.total) {
    await ex.query("UPDATE grupo SET estado_habilitacion = 'en_formacion' WHERE id = $1 AND estado_habilitacion = 'listo'", [grupoId]);
    p.estado = "en_formacion";
  }
  return { ok: true, progreso: p, estadoAnterior };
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
