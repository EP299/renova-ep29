import { db } from "@/lib/db";

export type ProyectoApoyado = {
  id: string;
  titulo: string;
  linea: string | null;
  meta: number;
  aportado: number;
};

export type HitoDonador = {
  orden: number;
  descripcion: string;
  estado: string;
  atribuido: number;
  evidencias: { descripcion: string | null; fecha: Date }[];
};

export type DetalleProyecto = {
  titulo: string;
  descripcion: string | null;
  meta: number;
  aportes: { monto: number; tx_hash: string; fecha: Date; anonimo: boolean }[];
  hitos: HitoDonador[];
};

/** Un proyecto por fila, con la suma de los aportes confirmados de este donador. */
export async function proyectosDelDonador(usuarioId: string): Promise<ProyectoApoyado[]> {
  const r = await db().query(
    `SELECT c.id, c.titulo, c.linea_tematica AS linea, c.meta, SUM(a.monto_usdc) AS aportado
       FROM aporte a
       JOIN donador d ON d.id = a.donador_id
       JOIN campana c ON c.id = a.campana_id
      WHERE d.usuario_id = $1 AND a.estado = 'confirmado'
      GROUP BY c.id
      ORDER BY MAX(a.fecha) DESC`,
    [usuarioId],
  );
  return r.rows.map((f) => ({ id: f.id, titulo: f.titulo, linea: f.linea, meta: Number(f.meta), aportado: Number(f.aportado) }));
}

/** null si el donador no tiene aportes confirmados en ese proyecto (nunca se ven los de otros, RF-38). */
export async function detalleDelDonador(usuarioId: string, campanaId: string): Promise<DetalleProyecto | null> {
  const aportes = (await db().query(
    `SELECT a.monto_usdc, a.tx_hash, a.fecha, a.anonimo
       FROM aporte a JOIN donador d ON d.id = a.donador_id
      WHERE d.usuario_id = $1 AND a.campana_id = $2 AND a.estado = 'confirmado'
      ORDER BY a.fecha DESC`,
    [usuarioId, campanaId],
  )).rows;
  if (!aportes.length) return null;

  const c = (await db().query("SELECT titulo, descripcion, meta FROM campana WHERE id = $1", [campanaId])).rows[0];
  if (!c) return null;

  const total = Number((await db().query(
    "SELECT COALESCE(SUM(monto_usdc), 0) AS t FROM aporte WHERE campana_id = $1 AND estado = 'confirmado'", [campanaId],
  )).rows[0].t);
  const mio = aportes.reduce((s, a) => s + Number(a.monto_usdc), 0);
  const parte = total > 0 ? mio / total : 0;

  const hitos = (await db().query(
    "SELECT id, orden, descripcion, monto, estado FROM hito WHERE campana_id = $1 ORDER BY orden", [campanaId],
  )).rows;
  const ev = (await db().query(
    `SELECT e.hito_id, e.descripcion, e.fecha FROM evidencia e JOIN hito h ON h.id = e.hito_id
      WHERE h.campana_id = $1 AND e.estado = 'aprobada' AND e.cumple_privacidad ORDER BY e.fecha`,
    [campanaId],
  )).rows;

  return {
    titulo: c.titulo,
    descripcion: c.descripcion,
    meta: Number(c.meta),
    aportes: aportes.map((a) => ({ monto: Number(a.monto_usdc), tx_hash: a.tx_hash, fecha: a.fecha, anonimo: a.anonimo })),
    hitos: hitos.map((h) => ({
      orden: h.orden,
      descripcion: h.descripcion,
      estado: h.estado,
      // Atribución proporcional (RF-30): solo hitos liberados reparten fondos.
      atribuido: h.estado === "liberado" ? Number(h.monto) * parte : 0,
      evidencias: ev.filter((e) => e.hito_id === h.id).map((e) => ({ descripcion: e.descripcion, fecha: e.fecha })),
    })),
  };
}
