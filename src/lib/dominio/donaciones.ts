// Dominio de donaciones (RF-28, RF-29). Funciones puras sobre un ejecutor {query(sql, params)}.
// Sin imports para poder probarlas con PGlite desde node (scripts/test-donaciones.mjs).
// registrarAporte abre su propia transacción: pasar un cliente dedicado (pool.connect()), no el pool.
// La atribución por hito (RF-30) NO se escribe aquí: aportes.ts la calcula al leer
// (proporcional al aporte) y la libera de hitos la registra al liberar fondos.

export type Ejecutor = {
  query(sql: string, params?: unknown[]): Promise<{ rows: any[] }>; // eslint-disable-line @typescript-eslint/no-explicit-any
};

const EPS = 1e-9;
const r7 = (n: number) => Math.round(n * 1e7) / 1e7;

/** COP -> USDC con tasa congelada (mismo cálculo y redondeo que copToUsdc del cliente Trustless Work). */
function aUsdc(cop: number, tasa: number): number {
  return r7(cop / tasa);
}

/** Suma de aportes confirmados (USDC). */
export async function montoFondeado(ex: Ejecutor, campanaId: string): Promise<number> {
  const r = await ex.query(
    "SELECT COALESCE(SUM(monto_usdc), 0) AS t FROM aporte WHERE campana_id = $1 AND estado = 'confirmado'",
    [campanaId],
  );
  return r7(Number(r.rows[0].t));
}

/** Meta de fondeo en USDC: suma de los hitos convertidos con la tasa congelada (coincide con el escrow). */
export async function metaUsdc(ex: Ejecutor, campanaId: string): Promise<number> {
  const c = await ex.query("SELECT presupuesto, tasa_cop_usdc AS tasa FROM campana WHERE id = $1", [campanaId]);
  if (!c.rows[0]) throw new Error("Campaña no encontrada.");
  const tasa = Number(c.rows[0].tasa);
  if (!Number.isFinite(tasa) || tasa <= 0) throw new Error("La campaña no tiene una tasa COP/USDC congelada.");
  const h = await ex.query("SELECT monto FROM hito WHERE campana_id = $1", [campanaId]);
  if (!h.rows.length) return aUsdc(Number(c.rows[0].presupuesto), tasa);
  return r7(h.rows.reduce((s, x) => s + aUsdc(Number(x.monto), tasa), 0));
}

export function restante(meta: number, fondeado: number): number {
  return Math.max(0, r7(meta - fondeado));
}

export type Resumen = { meta: number; fondeado: number; restante: number };
export type ResultadoAporte = ({ ok: true } & Resumen) | { ok: false; error: string };

/** Monto válido: número > 0 con hasta 7 decimales (precisión de Stellar). */
export function montoValido(monto: unknown): monto is number {
  return typeof monto === "number" && Number.isFinite(monto) && monto > 0 && Number(monto.toFixed(7)) === monto;
}

/** ¿Se puede aportar `monto` ahora? Campaña publicada, plazo vigente, monto válido y sin pasar el restante. */
export async function puedeAportar(
  ex: Ejecutor,
  campanaId: string,
  monto: unknown,
  ahora: Date = new Date(),
): Promise<ResultadoAporte> {
  const c = await ex.query("SELECT estado, plazo_financiacion FROM campana WHERE id = $1", [campanaId]);
  const f = c.rows[0];
  if (!f) return { ok: false, error: "Campaña no encontrada." };
  if (f.estado !== "publicada") return { ok: false, error: "La campaña no está abierta a aportes." };
  if (!f.plazo_financiacion || new Date(f.plazo_financiacion).getTime() <= ahora.getTime()) {
    return { ok: false, error: "El plazo de financiación de la campaña terminó." };
  }
  if (!montoValido(monto)) return { ok: false, error: "El monto debe ser mayor que cero y tener hasta 7 decimales." };
  let meta: number;
  try {
    meta = await metaUsdc(ex, campanaId);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo calcular la meta." };
  }
  const fondeado = await montoFondeado(ex, campanaId);
  const resto = restante(meta, fondeado);
  if (monto > resto + EPS) {
    return { ok: false, error: `El monto supera lo que falta por financiar (${resto} USDC).` };
  }
  return { ok: true, meta, fondeado, restante: resto };
}

export type AporteRegistrado = {
  id: string;
  campanaId: string;
  monto: number;
  txHash: string;
  anonimo: boolean;
  estado: string;
  /** true si ya existía como confirmado (reintento): no se duplicó. */
  repetido: boolean;
  /** true si este aporte hizo que la campaña pasara a en_ejecucion. */
  metaAlcanzada: boolean;
};

/**
 * Registra un aporte ya enviado a la red como 'confirmado'. Idempotente por tx_hash:
 * repetir el mismo hash devuelve la fila existente; un 'fallido'/'pendiente' previo se confirma.
 * Si el total confirmado alcanza la meta, la campaña pasa de publicada a en_ejecucion (SRS v0.3).
 * Lanza Error si el hash pertenece a otro aporte (otra campaña o donador).
 */
export async function registrarAporte(
  ex: Ejecutor,
  p: { campanaId: string; donadorId: string; monto: number; txHash: string; anonimo: boolean },
): Promise<AporteRegistrado> {
  if (!p.txHash || typeof p.txHash !== "string") throw new Error("Falta el hash de la transacción.");
  if (!montoValido(p.monto)) throw new Error("Monto no válido.");
  await ex.query("BEGIN");
  try {
    // Bloquea la campaña: serializa el cálculo del total y la transición.
    const c = await ex.query("SELECT id FROM campana WHERE id = $1 FOR UPDATE", [p.campanaId]);
    if (!c.rows[0]) throw new Error("Campaña no encontrada.");

    const previo = (await ex.query("SELECT id, campana_id, donador_id, monto_usdc, anonimo, estado FROM aporte WHERE tx_hash = $1", [p.txHash])).rows[0];
    let fila: { id: string; anonimo: boolean; estado: string };
    let repetido = false;
    if (previo) {
      if (previo.campana_id !== p.campanaId || previo.donador_id !== p.donadorId) {
        throw new Error("Ese hash de transacción ya está registrado en otro aporte.");
      }
      if (previo.estado === "confirmado") {
        repetido = true;
        fila = previo;
      } else {
        fila = (await ex.query(
          "UPDATE aporte SET estado = 'confirmado', monto_usdc = $2, anonimo = $3 WHERE id = $1 RETURNING id, anonimo, estado",
          [previo.id, p.monto, p.anonimo],
        )).rows[0];
      }
    } else {
      fila = (await ex.query(
        `INSERT INTO aporte (campana_id, donador_id, monto_usdc, tx_hash, anonimo, estado)
         VALUES ($1,$2,$3,$4,$5,'confirmado') RETURNING id, anonimo, estado`,
        [p.campanaId, p.donadorId, p.monto, p.txHash, p.anonimo],
      )).rows[0];
    }

    let metaAlcanzada = false;
    if (!repetido) {
      const meta = await metaUsdc(ex, p.campanaId);
      const total = await montoFondeado(ex, p.campanaId);
      if (total + EPS >= meta) {
        const u = await ex.query(
          "UPDATE campana SET estado = 'en_ejecucion' WHERE id = $1 AND estado = 'publicada' RETURNING id",
          [p.campanaId],
        );
        if (u.rows[0]) {
          metaAlcanzada = true;
          await ex.query(
            `INSERT INTO historial_estado (campana_id, estado_anterior, estado_nuevo, comentario, usuario_id)
             VALUES ($1,'publicada','en_ejecucion','Meta de financiación alcanzada',NULL)`,
            [p.campanaId],
          );
        }
      }
    }
    await ex.query("COMMIT");
    return {
      id: fila.id,
      campanaId: p.campanaId,
      monto: p.monto,
      txHash: p.txHash,
      anonimo: fila.anonimo,
      estado: "confirmado",
      repetido,
      metaAlcanzada,
    };
  } catch (e) {
    try { await ex.query("ROLLBACK"); } catch { /* conservar el error original */ }
    throw e;
  }
}

/** ¿Ya hay un aporte confirmado con ese hash? (para no reenviar un reintento). */
export async function aportePorHash(ex: Ejecutor, txHash: string) {
  const r = await ex.query("SELECT id, campana_id, donador_id, monto_usdc, anonimo, estado FROM aporte WHERE tx_hash = $1", [txHash]);
  return r.rows[0] ?? null;
}
