// Verificación de donadores externos (RF-05). Funciones puras sobre un ejecutor {query}.
type Consulta = { query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> };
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

export type EstadoVerificacion = "pendiente" | "verificado" | "rechazado";

export const ETIQUETA_VERIFICACION: Record<EstadoVerificacion, string> = {
  pendiente: "Pendiente de verificación",
  verificado: "Verificado",
  rechazado: "Rechazado",
};

export type Donador = {
  id: string;
  usuarioId: string;
  nombre: string;
  wallet: string;
  esFundacion: boolean;
  estado: EstadoVerificacion;
};

const SELECT_DONADOR = `SELECT d.id, d.usuario_id, d.nombre_o_razon_social, d.es_fundacion, d.estado_verificacion, u.wallet
                          FROM donador d JOIN usuario u ON u.id = d.usuario_id`;

function mapear(r: Record<string, unknown>): Donador {
  return {
    id: String(r.id),
    usuarioId: String(r.usuario_id),
    nombre: String(r.nombre_o_razon_social),
    wallet: String(r.wallet),
    esFundacion: Boolean(r.es_fundacion),
    estado: String(r.estado_verificacion) as EstadoVerificacion,
  };
}

export async function donadorDeUsuario(ex: Ejecutor, usuarioId: string): Promise<Donador | null> {
  const { rows } = await ex.query(`${SELECT_DONADOR} WHERE d.usuario_id = $1`, [usuarioId]);
  return rows[0] ? mapear(rows[0]) : null;
}

export async function listarDonadores(ex: Ejecutor, estado?: EstadoVerificacion): Promise<Donador[]> {
  const { rows } = estado
    ? await ex.query(`${SELECT_DONADOR} WHERE d.estado_verificacion = $1 ORDER BY d.nombre_o_razon_social`, [estado])
    : await ex.query(`${SELECT_DONADOR} ORDER BY d.nombre_o_razon_social`);
  return rows.map(mapear);
}

export type Resultado = { ok: true } | { ok: false; error: string };

// El comentario de rechazo se valida (5-300) pero no se guarda: el esquema no tiene columna para él.
export async function cambiarVerificacion(
  ex: Ejecutor,
  donadorId: string,
  estado: EstadoVerificacion,
  rsUsuarioId: string,
  comentario?: string,
): Promise<Resultado> {
  if (estado !== "pendiente" && estado !== "verificado" && estado !== "rechazado") {
    return { ok: false, error: "Estado no válido." };
  }
  if (estado === "rechazado") {
    const c = (comentario ?? "").trim();
    if (c.length < 5 || c.length > 300) {
      return { ok: false, error: "El comentario de rechazo debe tener entre 5 y 300 caracteres." };
    }
  }
  return enTransaccion(ex, async (c) => {
    const { rows } = await c.query("SELECT id FROM donador WHERE id = $1 FOR UPDATE", [donadorId]);
    if (!rows[0]) return { ok: false as const, error: "Donador no encontrado." };
    await c.query(
      "UPDATE donador SET estado_verificacion = $1, verificado_por = $2 WHERE id = $3",
      [estado, estado === "pendiente" ? null : rsUsuarioId, donadorId],
    );
    await c.query(
      "INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id) VALUES ($1, $2, 'donador', $3)",
      [rsUsuarioId, `verificar_donador:${estado}`, donadorId],
    );
    return { ok: true as const };
  });
}

// Solo un donador verificado puede donar (es_fundacion por sí solo no basta).
export async function puedeDonar(ex: Ejecutor, usuarioId: string): Promise<boolean> {
  const { rows } = await ex.query("SELECT estado_verificacion FROM donador WHERE usuario_id = $1", [usuarioId]);
  return rows[0]?.estado_verificacion === "verificado";
}
