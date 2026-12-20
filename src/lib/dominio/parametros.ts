// Parámetros del sistema (RF-06). Funciones puras con ejecutor {query} para probarlas con PGlite.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Ejecutor = { query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, any>[] }> };

export const CLAVES_PARAMETRO = ["presupuesto_minimo", "moneda_referencia", "tasa_cop_usdc", "dias_alerta_transito", "dias_alerta_validada"] as const;
export type ClaveParametro = (typeof CLAVES_PARAMETRO)[number];
export type Parametro = { clave: ClaveParametro; valor: string };
export type ResultadoParametro = { ok: true; valor: string } | { ok: false; error: string };

export async function listarParametros(ex: Ejecutor): Promise<Parametro[]> {
  const r = await ex.query("SELECT clave, valor FROM parametro WHERE clave = ANY($1::text[])", [
    [...CLAVES_PARAMETRO],
  ]);
  const porClave = new Map(r.rows.map((x) => [x.clave as string, x.valor as string]));
  return CLAVES_PARAMETRO.filter((c) => porClave.has(c)).map((c) => ({ clave: c, valor: porClave.get(c)! }));
}

// Devuelve el valor normalizado o un error.
export function validarParametro(clave: string, valorCrudo: string): ResultadoParametro {
  const valor = valorCrudo.trim();
  switch (clave) {
    case "presupuesto_minimo": {
      if (!/^\d+$/.test(valor)) return { ok: false, error: "El presupuesto mínimo debe ser un entero en COP." };
      const n = Number(valor);
      if (n < 1000 || n > 1_000_000_000) {
        return { ok: false, error: "El presupuesto mínimo debe estar entre 1.000 y 1.000.000.000 COP." };
      }
      return { ok: true, valor: String(n) };
    }
    case "tasa_cop_usdc": {
      if (!/^\d+(\.\d{1,4})?$/.test(valor)) {
        return { ok: false, error: "La tasa debe ser un número con hasta 4 decimales (usa punto)." };
      }
      const n = Number(valor);
      if (!(n > 0) || n > 100000) return { ok: false, error: "La tasa debe ser mayor que 0 y como máximo 100000." };
      return { ok: true, valor };
    }
    case "dias_alerta_transito":
    case "dias_alerta_validada": {
      if (!/^\d+$/.test(valor)) return { ok: false, error: "Los días deben ser un número entero." };
      const n = Number(valor);
      if (n < 1 || n > 365) return { ok: false, error: "Los días deben estar entre 1 y 365." };
      return { ok: true, valor: String(n) };
    }
    case "moneda_referencia":
      if (valor !== "COP") return { ok: false, error: "La moneda de referencia solo puede ser COP." };
      return { ok: true, valor: "COP" };
    default:
      return { ok: false, error: "Parámetro no permitido." };
  }
}

export async function actualizarParametro(
  ex: Ejecutor, clave: string, valor: string, usuarioId: string,
): Promise<ResultadoParametro> {
  const v = validarParametro(clave, valor);
  if (!v.ok) return v;
  await ex.query("BEGIN");
  try {
    const r = await ex.query("UPDATE parametro SET valor = $2 WHERE clave = $1 RETURNING clave", [clave, v.valor]);
    if (r.rows.length === 0) {
      await ex.query("ROLLBACK");
      return { ok: false, error: "El parámetro no existe en la base de datos." };
    }
    await ex.query(
      "INSERT INTO auditoria (usuario_id, accion, entidad) VALUES ($1, $2, 'parametro')",
      [usuarioId, `cambiar_parametro:${clave}=${v.valor}`],
    );
    await ex.query("COMMIT");
    return v;
  } catch (e) {
    await ex.query("ROLLBACK");
    throw e;
  }
}
