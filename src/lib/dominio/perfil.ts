// Perfil público de impacto de una organización (issue #32). Se puede ver sin iniciar sesión.
// Nunca expone datos personales: ni contacto, ni responsable, ni archivos. Solo nombre de la organización,
// estado del sello, su wallet pública (para verificarlo) y datos ya públicos de sus campañas.
import type { Consulta } from "./aportes";

const ESTADOS_PUBLICOS = ["publicada", "en_ejecucion", "completada"];

export type PerfilOrganizacion = {
  id: string;
  nombre: string;
  /** habilitado | revocado | ... (el sello solo se muestra como vigente si está habilitado). */
  habilitacion: string;
  /** Wallet pública de la organización, para verificar el sello en cadena. */
  wallet: string;
  motivo: string | null;
  actividades: string | null;
  fotoId: string | null;
  campanas: { id: string; titulo: string; estado: string; portadaId: string | null; lineaTematica: string | null; ods: string[]; evidenciasAprobadas: number; hitosLiberados: number }[];
  /** Evidencias aprobadas y aptas para mostrar (sin datos personales de menores). */
  evidenciasAprobadas: number;
  hitosLiberados: number;
  /** Donaciones en especie ya entregadas o en uso (cuenta de unidades registradas; no suma valores). */
  donacionesEnEspecieEntregadas: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** null si la organización no existe o todavía no tiene campañas públicas. */
export async function perfilOrganizacion(ex: Consulta, grupoId: string): Promise<PerfilOrganizacion | null> {
  if (!UUID.test(grupoId)) return null;
  const g = (await ex.query(
    `SELECT g.id, g.nombre_organizacion, g.estado_habilitacion, g.motivo, g.actividades, g.foto_id, u.wallet
       FROM grupo g JOIN usuario u ON u.id = g.usuario_id WHERE g.id = $1 AND u.activo = true`,
    [grupoId],
  )).rows[0];
  if (!g) return null;
  const camp = (await ex.query(
    "SELECT id, titulo, estado, portada_id, linea_tematica, ods FROM campana WHERE grupo_id = $1 AND estado = ANY($2::text[]) ORDER BY publicada_en DESC NULLS LAST, titulo",
    [grupoId, ESTADOS_PUBLICOS],
  )).rows;
  if (camp.length === 0) return null;
  const ids = camp.map((c) => c.id as string);
  const [evc, hic] = await Promise.all([
    ex.query(
      `SELECT h.campana_id, count(*)::int AS n FROM evidencia e JOIN hito h ON h.id = e.hito_id
        WHERE h.campana_id = ANY($1::uuid[]) AND e.estado = 'aprobada' AND e.cumple_privacidad GROUP BY h.campana_id`,
      [ids],
    ),
    ex.query("SELECT campana_id, count(*)::int AS n FROM hito WHERE campana_id = ANY($1::uuid[]) AND estado = 'liberado' GROUP BY campana_id", [ids]),
  ]);
  const porCampana = (r: { rows: Record<string, unknown>[] }) => new Map(r.rows.map((x) => [x.campana_id as string, Number(x.n)]));
  const evMap = porCampana(evc);
  const hiMap = porCampana(hic);
  const [ev, hi, es] = await Promise.all([
    ex.query(
      `SELECT count(*)::int AS n FROM evidencia e JOIN hito h ON h.id = e.hito_id
        WHERE h.campana_id = ANY($1::uuid[]) AND e.estado = 'aprobada' AND e.cumple_privacidad`,
      [ids],
    ),
    ex.query("SELECT count(*)::int AS n FROM hito WHERE campana_id = ANY($1::uuid[]) AND estado = 'liberado'", [ids]),
    ex.query("SELECT count(*)::int AS n FROM donacion_especie WHERE campana_id = ANY($1::uuid[]) AND estado IN ('entregada','en_uso')", [ids]),
  ]);
  return {
    id: g.id as string,
    nombre: g.nombre_organizacion as string,
    habilitacion: g.estado_habilitacion as string,
    wallet: g.wallet as string,
    motivo: (g.motivo as string | null) ?? null,
    actividades: (g.actividades as string | null) ?? null,
    fotoId: (g.foto_id as string | null) ?? null,
    campanas: camp.map((c) => ({
      id: c.id as string, titulo: c.titulo as string, estado: c.estado as string, portadaId: (c.portada_id as string | null) ?? null, lineaTematica: (c.linea_tematica as string | null) ?? null, ods: (c.ods as string[] | null) ?? [],
      evidenciasAprobadas: evMap.get(c.id as string) ?? 0, hitosLiberados: hiMap.get(c.id as string) ?? 0,
    })),
    evidenciasAprobadas: Number(ev.rows[0].n),
    hitosLiberados: Number(hi.rows[0].n),
    donacionesEnEspecieEntregadas: Number(es.rows[0].n),
  };
}
