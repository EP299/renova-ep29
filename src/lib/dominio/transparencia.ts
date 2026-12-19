// Transparencia pública por campaña (RF-37, RF-40): se puede auditar sin iniciar sesión.
// Nunca expone datos personales: ni donadores, ni contacto, ni archivos (archivo_key); solo hashes de transacción.
import type { Consulta } from "./aportes";

// Los módulos de dominio no importan a sus hermanos en runtime (los scripts de prueba corren con Node sin resolver extensiones).
const aUsdc = (cop: number, tasa: number | null) => (tasa != null && Number.isFinite(tasa) && tasa > 0 ? cop / tasa : null);

export const ESTADOS_TRANSPARENCIA = ["publicada", "en_ejecucion", "completada"];

export type HitoPublico = {
  orden: number;
  descripcion: string;
  estado: string;
  /** En la moneda de la campaña (USDC si hay tasa congelada; si no, COP). */
  monto: number;
  releaseTxHash: string | null;
  liberadoEn: Date | null;
  evidencias: { descripcion: string | null; sha256: string | null; fecha: Date }[];
};

export type Transparencia = {
  id: string;
  titulo: string;
  organizacion: string;
  estado: string;
  moneda: "COP" | "USDC";
  escrowId: string | null;
  escrowTxHash: string | null;
  /** Siempre en USDC. */
  recibido: number;
  /** USDC de los hitos liberados; null si la campaña no tiene tasa congelada. */
  liberado: number | null;
  /** recibido - liberado (no negativo); null si no hay tasa. */
  pendiente: number | null;
  hitos: HitoPublico[];
  aportes: { monto: number; txHash: string; fecha: Date }[];
};

/** null si la campaña no existe o no es pública. */
export async function transparenciaCampana(ex: Consulta, campanaId: string): Promise<Transparencia | null> {
  const c = (await ex.query(
    `SELECT c.id, c.titulo, c.estado, c.escrow_id, c.escrow_tx_hash, c.tasa_cop_usdc AS tasa, g.nombre_organizacion
       FROM campana c JOIN grupo g ON g.id = c.grupo_id
      WHERE c.id = $1 AND c.estado = ANY($2::text[])`,
    [campanaId, ESTADOS_TRANSPARENCIA],
  )).rows[0];
  if (!c) return null;
  const tasa = c.tasa == null ? null : Number(c.tasa);
  const enUsdc = aUsdc(1, tasa) != null;

  const [rh, re, ra] = await Promise.all([
    ex.query("SELECT id, orden, descripcion, monto, estado, release_tx_hash, liberado_en FROM hito WHERE campana_id = $1 ORDER BY orden", [campanaId]),
    ex.query(
      `SELECT e.hito_id, e.descripcion, e.sha256, e.fecha FROM evidencia e JOIN hito h ON h.id = e.hito_id
        WHERE h.campana_id = $1 AND e.estado = 'aprobada' AND e.cumple_privacidad ORDER BY e.fecha`,
      [campanaId],
    ),
    ex.query(
      "SELECT monto_usdc, tx_hash, fecha FROM aporte WHERE campana_id = $1 AND estado = 'confirmado' ORDER BY fecha",
      [campanaId],
    ),
  ]);

  const aportes = ra.rows.map((a) => ({ monto: Number(a.monto_usdc), txHash: a.tx_hash as string, fecha: a.fecha as Date }));
  const recibido = aportes.reduce((s, a) => s + a.monto, 0);
  const hitos: HitoPublico[] = rh.rows.map((h) => ({
    orden: h.orden as number,
    descripcion: h.descripcion as string,
    estado: h.estado as string,
    monto: aUsdc(Number(h.monto), tasa) ?? Number(h.monto),
    releaseTxHash: (h.release_tx_hash as string | null) ?? null,
    liberadoEn: (h.liberado_en as Date | null) ?? null,
    evidencias: re.rows
      .filter((e) => e.hito_id === h.id)
      .map((e) => ({ descripcion: e.descripcion as string | null, sha256: e.sha256 as string | null, fecha: e.fecha as Date })),
  }));
  const liberado = enUsdc ? hitos.filter((h) => h.estado === "liberado").reduce((s, h) => s + h.monto, 0) : null;

  return {
    id: c.id as string,
    titulo: c.titulo as string,
    organizacion: c.nombre_organizacion as string,
    estado: c.estado as string,
    moneda: enUsdc ? "USDC" : "COP",
    escrowId: (c.escrow_id as string | null) ?? null,
    escrowTxHash: (c.escrow_tx_hash as string | null) ?? null,
    recibido,
    liberado,
    pendiente: liberado == null ? null : Math.max(0, recibido - liberado),
    hitos,
    aportes,
  };
}
