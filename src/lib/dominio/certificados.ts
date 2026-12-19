// Certificados de donación (RF-36): RS emite uno por aporte confirmado, con el hash de la transacción.
// El donador solo ve los suyos. El PDF se genera desde la página imprimible del navegador (sin dependencias).
import type { Consulta } from "./aportes";

export class ErrorCertificado extends Error {}

export type CertificadoDatos = {
  aporteId: string;
  donador: string;
  campana: string;
  organizacion: string;
  /** USDC. */
  monto: number;
  fechaAporte: Date;
  txHash: string;
  emitidoEn: Date;
};

export type AportePendiente = {
  aporteId: string;
  donador: string;
  campana: string;
  monto: number;
  fecha: Date;
  txHash: string;
};

/** Aportes confirmados sin certificado (para que RS los emita). */
export async function aportesSinCertificado(ex: Consulta): Promise<AportePendiente[]> {
  const r = await ex.query(
    `SELECT a.id, a.monto_usdc, a.tx_hash, a.fecha, d.nombre_o_razon_social AS donador, c.titulo AS campana
       FROM aporte a
       JOIN donador d ON d.id = a.donador_id
       JOIN campana c ON c.id = a.campana_id
       LEFT JOIN certificado_donacion cd ON cd.aporte_id = a.id
      WHERE a.estado = 'confirmado' AND cd.id IS NULL
      ORDER BY a.fecha`,
  );
  return r.rows.map((f) => ({
    aporteId: f.id as string,
    donador: f.donador as string,
    campana: f.campana as string,
    monto: Number(f.monto_usdc),
    fecha: f.fecha as Date,
    txHash: f.tx_hash as string,
  }));
}

/** Emite el certificado de un aporte confirmado; deja auditoría. Rechaza el segundo intento: nunca duplica. */
export async function emitirCertificado(ex: Consulta, aporteId: string, rsId: string): Promise<void> {
  const a = (await ex.query("SELECT id, tx_hash, estado FROM aporte WHERE id = $1", [aporteId])).rows[0];
  if (!a) throw new ErrorCertificado("El aporte no existe.");
  if (a.estado !== "confirmado") throw new ErrorCertificado("Solo se certifican aportes confirmados en la red.");
  const ins = await ex.query(
    `INSERT INTO certificado_donacion (aporte_id, tx_hash, emitido_por) VALUES ($1, $2, $3)
     ON CONFLICT (aporte_id) DO NOTHING RETURNING id`,
    [aporteId, a.tx_hash, rsId],
  );
  if (!ins.rows.length) throw new ErrorCertificado("Este aporte ya tiene certificado.");
  await ex.query(
    "INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id) VALUES ($1, 'emitir_certificado_donacion', 'aporte', $2)",
    [rsId, aporteId],
  );
}

const SELECT_CERT = `
  SELECT a.id AS aporte_id, a.monto_usdc, a.fecha, cd.tx_hash, cd.fecha AS emitido_en,
         d.nombre_o_razon_social AS donador, c.titulo AS campana, g.nombre_organizacion
    FROM certificado_donacion cd
    JOIN aporte a ON a.id = cd.aporte_id
    JOIN donador d ON d.id = a.donador_id
    JOIN campana c ON c.id = a.campana_id
    JOIN grupo g ON g.id = c.grupo_id`;

const mapear = (f: Record<string, unknown>): CertificadoDatos => ({
  aporteId: f.aporte_id as string,
  donador: f.donador as string,
  campana: f.campana as string,
  organizacion: f.nombre_organizacion as string,
  monto: Number(f.monto_usdc),
  fechaAporte: f.fecha as Date,
  txHash: f.tx_hash as string,
  emitidoEn: f.emitido_en as Date,
});

/** Certificados del donador (nunca los de otros). */
export async function certificadosDelDonador(ex: Consulta, usuarioId: string): Promise<CertificadoDatos[]> {
  const r = await ex.query(`${SELECT_CERT} WHERE d.usuario_id = $1 ORDER BY cd.fecha DESC`, [usuarioId]);
  return r.rows.map(mapear);
}

/** null si el aporte no es del donador o aún no tiene certificado. */
export async function certificadoDelDonador(ex: Consulta, usuarioId: string, aporteId: string): Promise<CertificadoDatos | null> {
  const r = await ex.query(`${SELECT_CERT} WHERE d.usuario_id = $1 AND a.id = $2`, [usuarioId, aporteId]);
  return r.rows[0] ? mapear(r.rows[0]) : null;
}

/** Aportes confirmados del donador que aún esperan certificado (para mostrar "pendiente"). */
export async function aportesDelDonadorSinCertificado(ex: Consulta, usuarioId: string): Promise<{ aporteId: string; campana: string; monto: number; fecha: Date }[]> {
  const r = await ex.query(
    `SELECT a.id, a.monto_usdc, a.fecha, c.titulo AS campana
       FROM aporte a JOIN donador d ON d.id = a.donador_id JOIN campana c ON c.id = a.campana_id
       LEFT JOIN certificado_donacion cd ON cd.aporte_id = a.id
      WHERE d.usuario_id = $1 AND a.estado = 'confirmado' AND cd.id IS NULL ORDER BY a.fecha DESC`,
    [usuarioId],
  );
  return r.rows.map((f) => ({ aporteId: f.id as string, campana: f.campana as string, monto: Number(f.monto_usdc), fecha: f.fecha as Date }));
}
