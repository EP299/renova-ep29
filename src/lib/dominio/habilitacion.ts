// Dominio de habilitación (RF-11..RF-15). Funciones puras sobre un ejecutor {query(sql, params)}.
// Sin imports para poder probarlas con PGlite desde node (scripts/test-habilitacion.mjs).
// registrarEmision abre su propia transacción: pasar un cliente dedicado (pool.connect()), no el pool.

export type Ejecutor = {
  query(sql: string, params?: unknown[]): Promise<{ rows: any[] }>; // eslint-disable-line @typescript-eslint/no-explicit-any
};

export type GrupoHab = {
  id: string;
  usuario_id: string;
  nombre_organizacion: string;
  estado_habilitacion: string;
  wallet: string;
  aprobado_en: string | null;
};

const SELECT_GRUPO = `SELECT g.id, g.usuario_id, g.nombre_organizacion, g.estado_habilitacion, g.aprobado_en, u.wallet
  FROM grupo g JOIN usuario u ON u.id = g.usuario_id`;

export async function grupoDeUsuario(ex: Ejecutor, usuarioId: string): Promise<GrupoHab | null> {
  const r = await ex.query(`${SELECT_GRUPO} WHERE g.usuario_id = $1`, [usuarioId]);
  return r.rows[0] ?? null;
}

export async function grupoPorId(ex: Ejecutor, grupoId: string): Promise<GrupoHab | null> {
  const r = await ex.query(`${SELECT_GRUPO} WHERE g.id = $1`, [grupoId]);
  return r.rows[0] ?? null;
}

/** Grupos 'listo' y 'habilitado' para la pantalla de RS. */
export async function listarGruposHabilitacion(ex: Ejecutor): Promise<GrupoHab[]> {
  const r = await ex.query(
    `${SELECT_GRUPO} WHERE g.estado_habilitacion IN ('listo','habilitado') ORDER BY g.estado_habilitacion, g.nombre_organizacion`,
  );
  return r.rows;
}

export async function selloDeGrupo(ex: Ejecutor, grupoId: string) {
  const r = await ex.query(
    "SELECT asset_code, emisor, tx_hash, estado, emitido_en FROM sello WHERE grupo_id = $1",
    [grupoId],
  );
  return (r.rows[0] ?? null) as
    | { asset_code: string; emisor: string; tx_hash: string | null; estado: string; emitido_en: string }
    | null;
}

/** Datos públicos del sello por wallet: solo nombre de la organización, fecha y hash (sin contacto ni PII). */
export async function selloPublicoPorWallet(
  ex: Ejecutor,
  wallet: string,
): Promise<{ nombre: string; fecha: string; txHash: string | null } | null> {
  const r = await ex.query(
    `SELECT g.nombre_organizacion AS nombre, COALESCE(g.aprobado_en, s.emitido_en) AS fecha, s.tx_hash
       FROM sello s JOIN grupo g ON g.id = s.grupo_id JOIN usuario u ON u.id = g.usuario_id
      WHERE u.wallet = $1`,
    [wallet],
  );
  const f = r.rows[0];
  if (!f) return null;
  return { nombre: f.nombre, fecha: f.fecha instanceof Date ? f.fecha.toISOString() : String(f.fecha), txHash: f.tx_hash ?? null };
}

/**
 * Registra la emisión del sello en una sola transacción. Idempotente: si el grupo ya está
 * 'habilitado' no duplica nada y devuelve { creado: false }. Solo acepta grupos 'listo'.
 */
export async function registrarEmision(
  ex: Ejecutor,
  p: { grupoId: string; aprobadoPor: string; emisor: string; txHash: string },
): Promise<{ creado: boolean }> {
  await ex.query("BEGIN");
  try {
    const g = await ex.query("SELECT estado_habilitacion FROM grupo WHERE id = $1 FOR UPDATE", [p.grupoId]);
    const estado = g.rows[0]?.estado_habilitacion as string | undefined;
    if (!estado) throw new Error("El grupo no existe.");
    if (estado === "habilitado") {
      await ex.query("COMMIT");
      return { creado: false };
    }
    if (estado !== "listo") throw new Error("Solo se puede habilitar un grupo en estado 'listo'.");
    await ex.query(
      "UPDATE grupo SET estado_habilitacion = 'habilitado', aprobado_en = now(), aprobado_por = $2 WHERE id = $1",
      [p.grupoId, p.aprobadoPor],
    );
    await ex.query(
      `INSERT INTO sello (grupo_id, asset_code, emisor, tx_hash, estado) VALUES ($1, 'RENOVA', $2, $3, 'vigente')
       ON CONFLICT (grupo_id) DO NOTHING`,
      [p.grupoId, p.emisor, p.txHash],
    );
    await ex.query(
      "INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id) VALUES ($1, 'aprobar_habilitacion', 'grupo', $2)",
      [p.aprobadoPor, p.grupoId],
    );
    await ex.query("COMMIT");
    return { creado: true };
  } catch (e) {
    try {
      await ex.query("ROLLBACK");
    } catch {
      // no ocultar el error original
    }
    throw e;
  }
}

/**
 * Registra la revocación del sello en una sola transacción. Idempotente: si el grupo ya está
 * 'revocado' no duplica nada y devuelve { revocado: false }. Solo acepta grupos 'habilitado'.
 * Abre su propia transacción: pasar un cliente dedicado.
 */
export async function registrarRevocacion(
  ex: Ejecutor,
  p: { grupoId: string; revocadoPor: string; motivo: string; txHash: string },
): Promise<{ revocado: boolean }> {
  await ex.query("BEGIN");
  try {
    const g = await ex.query("SELECT estado_habilitacion FROM grupo WHERE id = $1 FOR UPDATE", [p.grupoId]);
    const estado = g.rows[0]?.estado_habilitacion as string | undefined;
    if (!estado) throw new Error("El grupo no existe.");
    if (estado === "revocado") {
      await ex.query("COMMIT");
      return { revocado: false };
    }
    if (estado !== "habilitado") throw new Error("Solo se puede revocar el sello de un grupo 'habilitado'.");
    await ex.query("UPDATE grupo SET estado_habilitacion = 'revocado' WHERE id = $1", [p.grupoId]);
    await ex.query("UPDATE sello SET estado = 'revocado', revocacion_tx_hash = $2 WHERE grupo_id = $1", [p.grupoId, p.txHash]);
    await ex.query(
      "INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id) VALUES ($1, $2, 'grupo', $3)",
      [p.revocadoPor, `revocar_sello:${p.motivo.slice(0, 100)}`, p.grupoId],
    );
    await ex.query("COMMIT");
    return { revocado: true };
  } catch (e) {
    try {
      await ex.query("ROLLBACK");
    } catch {
      // no ocultar el error original
    }
    throw e;
  }
}
