// Lógica de dominio de campañas (RF-17..RF-26). Funciones puras que reciben un ejecutor
// {query(sql, params)} sobre UNA sola conexión (cliente de pg o PGlite).
export type Ejecutor = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> }; // eslint-disable-line @typescript-eslint/no-explicit-any

export type Estado =
  | "borrador" | "subida" | "en_revision" | "corregida" | "aprobada"
  | "publicada" | "en_ejecucion" | "completada" | "rechazada" | "cancelada";
export type Actor = "grupo" | "rs";

export class ErrorDominio extends Error {}

export type CampanaInput = {
  titulo: string;
  descripcion: string;
  meta: number;
  presupuesto: number;
  entregables: string[];
  hitos: { descripcion: string; monto: number }[];
};

export const ESTADOS_EDITABLES: Estado[] = ["borrador", "subida", "corregida"];

// Tabla de transiciones (SRS 6.2): [desde][hacia] = actor permitido.
export const TRANSICIONES: Partial<Record<Estado, Partial<Record<Estado, Actor>>>> = {
  borrador: { subida: "grupo" },
  subida: { en_revision: "grupo" },
  en_revision: { corregida: "rs", aprobada: "rs", rechazada: "rs" },
  corregida: { en_revision: "grupo" },
};

const cop = (n: number) => "$" + Math.round(n).toLocaleString("es-CO");

/** RF-17: solo grupos habilitados crean campañas. Punto único para relajarlo en la demo. */
export function grupoPuedeCrearCampanas(estadoHabilitacion: string): boolean {
  return estadoHabilitacion === "habilitado";
}

/** Gancho: se llamará al aprobar (creación del escrow). Pendiente del orquestador. */
export async function alAprobar(campanaId: string): Promise<void> {
  // TODO(orquestador): crear escrow en Trustless Work para la campaña aprobada.
  void campanaId;
}

export function normalizar(i: CampanaInput): CampanaInput {
  return {
    titulo: String(i.titulo ?? "").trim(),
    descripcion: String(i.descripcion ?? "").trim(),
    meta: Number(i.meta),
    presupuesto: Number(i.presupuesto),
    entregables: (i.entregables ?? []).map((e) => String(e).trim()).filter(Boolean),
    hitos: (i.hitos ?? []).map((h) => ({ descripcion: String(h.descripcion ?? "").trim(), monto: Number(h.monto) })).filter((h) => h.descripcion || h.monto),
  };
}

/** Validación mínima para guardar un borrador (restricciones de la BD y longitudes). */
export function validarBasico(i: CampanaInput): string[] {
  const e: string[] = [];
  if (!i.titulo) e.push("El título es obligatorio.");
  if (i.titulo.length > 200) e.push("El título no puede superar 200 caracteres.");
  if (i.descripcion.length > 5000) e.push("La descripción no puede superar 5000 caracteres.");
  if (!Number.isFinite(i.meta) || i.meta <= 0) e.push("La meta debe ser un número mayor que cero.");
  if (!Number.isFinite(i.presupuesto) || i.presupuesto <= 0) e.push("El presupuesto debe ser un número mayor que cero.");
  if (i.entregables.length > 50 || i.hitos.length > 50) e.push("Demasiados entregables o hitos (máximo 50).");
  if (i.entregables.some((x) => x.length > 500) || i.hitos.some((h) => h.descripcion.length > 500)) e.push("Cada entregable o hito admite hasta 500 caracteres.");
  i.hitos.forEach((h, k) => {
    if (!h.descripcion) e.push(`El hito ${k + 1} necesita descripción.`);
    if (!Number.isFinite(h.monto) || h.monto <= 0) e.push(`El monto del hito ${k + 1} debe ser mayor que cero.`);
  });
  return e;
}

export async function presupuestoMinimo(db: Ejecutor): Promise<number> {
  const r = await db.query("SELECT valor FROM parametro WHERE clave = 'presupuesto_minimo'");
  const v = Number(r.rows[0]?.valor);
  return Number.isFinite(v) ? v : 0;
}

/** Validaciones para subir (RF-19, RF-20 y completitud). Devuelve lista de errores. */
export function validarParaSubir(i: CampanaInput, minimo: number): string[] {
  const e = validarBasico(i);
  if (!i.descripcion) e.push("La descripción es obligatoria.");
  if (i.entregables.length < 1) e.push("Agrega al menos un entregable.");
  if (i.hitos.length < 1) e.push("Agrega al menos un hito.");
  if (Number.isFinite(i.presupuesto) && i.presupuesto < minimo)
    e.push(`El presupuesto debe ser al menos ${cop(minimo)} (mínimo vigente).`);
  if (i.hitos.length && i.hitos.every((h) => Number.isFinite(h.monto))) {
    const suma = i.hitos.reduce((a, h) => a + h.monto, 0);
    const dif = i.presupuesto - suma;
    if (Math.abs(dif) > 0.005)
      e.push(dif > 0
        ? `La suma de los hitos (${cop(suma)}) no coincide con el presupuesto (${cop(i.presupuesto)}): faltan ${cop(dif)}.`
        : `La suma de los hitos (${cop(suma)}) no coincide con el presupuesto (${cop(i.presupuesto)}): sobran ${cop(-dif)}.`);
  }
  return e;
}

async function conTx<T>(db: Ejecutor, fn: () => Promise<T>): Promise<T> {
  await db.query("BEGIN");
  try {
    const r = await fn();
    await db.query("COMMIT");
    return r;
  } catch (err) {
    try { await db.query("ROLLBACK"); } catch { /* conservar error original */ }
    throw err;
  }
}

async function reemplazarHijos(db: Ejecutor, campanaId: string, i: CampanaInput) {
  await db.query("DELETE FROM entregable WHERE campana_id = $1", [campanaId]);
  await db.query("DELETE FROM hito WHERE campana_id = $1", [campanaId]);
  for (const d of i.entregables) await db.query("INSERT INTO entregable (campana_id, descripcion) VALUES ($1,$2)", [campanaId, d]);
  let orden = 1;
  for (const h of i.hitos) await db.query("INSERT INTO hito (campana_id, orden, descripcion, monto) VALUES ($1,$2,$3,$4)", [campanaId, orden++, h.descripcion, h.monto]);
}

export async function crearBorrador(db: Ejecutor, grupoId: string, input: CampanaInput, usuarioId: string): Promise<string> {
  const g = await db.query("SELECT estado_habilitacion FROM grupo WHERE id = $1", [grupoId]);
  if (!g.rows[0]) throw new ErrorDominio("Grupo no encontrado.");
  if (g.rows[0].estado_habilitacion === "revocado")
    throw new ErrorDominio("El Sello Renova de tu organización fue revocado; no está habilitada para crear campañas nuevas.");
  if (!grupoPuedeCrearCampanas(g.rows[0].estado_habilitacion))
    throw new ErrorDominio("Tu organización aún no está habilitada. Completa los cursos y espera la aprobación de Renova para crear campañas.");
  const i = normalizar(input);
  const errs = validarBasico(i);
  if (errs.length) throw new ErrorDominio(errs.join(" "));
  return conTx(db, async () => {
    const r = await db.query(
      "INSERT INTO campana (grupo_id, titulo, descripcion, meta, presupuesto) VALUES ($1,$2,$3,$4,$5) RETURNING id",
      [grupoId, i.titulo, i.descripcion, i.meta, i.presupuesto],
    );
    const id = r.rows[0].id as string;
    await reemplazarHijos(db, id, i);
    await db.query("INSERT INTO historial_estado (campana_id, estado_anterior, estado_nuevo, comentario, usuario_id) VALUES ($1,NULL,'borrador',NULL,$2)", [id, usuarioId]);
    return id;
  });
}

export async function actualizarCampana(db: Ejecutor, campanaId: string, input: CampanaInput): Promise<void> {
  const c = await db.query("SELECT estado FROM campana WHERE id = $1", [campanaId]);
  if (!c.rows[0]) throw new ErrorDominio("Campaña no encontrada.");
  if (!ESTADOS_EDITABLES.includes(c.rows[0].estado))
    throw new ErrorDominio(`La campaña no se puede editar en estado "${c.rows[0].estado}".`);
  const i = normalizar(input);
  const errs = validarBasico(i);
  if (errs.length) throw new ErrorDominio(errs.join(" "));
  await conTx(db, async () => {
    await db.query("UPDATE campana SET titulo=$2, descripcion=$3, meta=$4, presupuesto=$5 WHERE id=$1", [campanaId, i.titulo, i.descripcion, i.meta, i.presupuesto]);
    await reemplazarHijos(db, campanaId, i);
  });
}

export async function cargarEntrada(db: Ejecutor, campanaId: string): Promise<CampanaInput> {
  const c = await db.query("SELECT titulo, descripcion, meta, presupuesto FROM campana WHERE id=$1", [campanaId]);
  const e = await db.query("SELECT descripcion FROM entregable WHERE campana_id=$1 ORDER BY id", [campanaId]);
  const h = await db.query("SELECT descripcion, monto FROM hito WHERE campana_id=$1 ORDER BY orden", [campanaId]);
  const r = c.rows[0];
  return {
    titulo: r.titulo, descripcion: r.descripcion ?? "", meta: Number(r.meta), presupuesto: Number(r.presupuesto),
    entregables: e.rows.map((x) => x.descripcion),
    hitos: h.rows.map((x) => ({ descripcion: x.descripcion, monto: Number(x.monto) })),
  };
}

/** Cambia el estado aplicando la tabla de transiciones. Escribe historial_estado. */
export async function cambiarEstado(
  db: Ejecutor, campanaId: string, nuevo: Estado, actor: Actor, usuarioId: string, comentario?: string,
): Promise<void> {
  const c = await db.query("SELECT estado FROM campana WHERE id = $1", [campanaId]);
  if (!c.rows[0]) throw new ErrorDominio("Campaña no encontrada.");
  const actual = c.rows[0].estado as Estado;
  const permitido = TRANSICIONES[actual]?.[nuevo];
  if (!permitido) throw new ErrorDominio(`Transición no permitida: ${actual} → ${nuevo}.`);
  if (permitido !== actor) throw new ErrorDominio(`Solo ${permitido === "rs" ? "Renova (revisión)" : "el grupo"} puede pasar de ${actual} a ${nuevo}.`);
  const com = (comentario ?? "").trim();
  if ((nuevo === "corregida" || nuevo === "rechazada") && !com)
    throw new ErrorDominio(nuevo === "corregida" ? "Las observaciones son obligatorias al devolver la campaña." : "El motivo es obligatorio al rechazar la campaña.");
  if (com.length > 2000) throw new ErrorDominio("El comentario no puede superar 2000 caracteres.");
  if (actual === "borrador" && nuevo === "subida") {
    const errs = validarParaSubir(await cargarEntrada(db, campanaId), await presupuestoMinimo(db));
    if (errs.length) throw new ErrorDominio(errs.join(" "));
  }
  await conTx(db, async () => {
    const u = await db.query("UPDATE campana SET estado=$2 WHERE id=$1 AND estado=$3 RETURNING id", [campanaId, nuevo, actual]);
    if (!u.rows[0]) throw new ErrorDominio("La campaña cambió de estado; recarga e intenta de nuevo.");
    await db.query("INSERT INTO historial_estado (campana_id, estado_anterior, estado_nuevo, comentario, usuario_id) VALUES ($1,$2,$3,$4,$5)", [campanaId, actual, nuevo, com || null, usuarioId]);
  });
  if (nuevo === "aprobada") await alAprobar(campanaId);
}

/** Atajo del grupo: valida y lleva la campaña a en_revision (borrador→subida→en_revision, o corregida→en_revision). */
export async function enviarARevision(db: Ejecutor, campanaId: string, usuarioId: string): Promise<void> {
  const c = await db.query("SELECT estado FROM campana WHERE id = $1", [campanaId]);
  const estado = c.rows[0]?.estado as Estado | undefined;
  if (!estado) throw new ErrorDominio("Campaña no encontrada.");
  if (estado === "borrador") await cambiarEstado(db, campanaId, "subida", "grupo", usuarioId);
  if (estado === "borrador" || estado === "subida" || estado === "corregida") {
    if (estado === "corregida") {
      const errs = validarParaSubir(await cargarEntrada(db, campanaId), await presupuestoMinimo(db));
      if (errs.length) throw new ErrorDominio(errs.join(" "));
    }
    await cambiarEstado(db, campanaId, "en_revision", "grupo", usuarioId);
    return;
  }
  throw new ErrorDominio(`No se puede enviar a revisión desde el estado "${estado}".`);
}
