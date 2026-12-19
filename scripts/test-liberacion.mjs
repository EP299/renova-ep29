import { PGlite } from "@electric-sql/pglite";
import { migrate } from "./lib/db.mjs";
import {
  verificarCompletable, verificarAprobable, verificarLiberable, registrarPaso, registrarLiberacion,
  evidenciaParaEscrow, datosHitoEscrow, ACCION_COMPLETAR, ACCION_APROBAR,
} from "../src/lib/dominio/liberacion.ts";

const pg = new PGlite();
const client = {
  async query(sql, params) {
    if (params && params.length) return pg.query(sql, params);
    const res = await pg.exec(sql);
    return res[res.length - 1] ?? { rows: [] };
  },
};
await migrate(client);
const ins = async (sql, p) => (await pg.query(sql, p)).rows[0];
const ug = await ins("INSERT INTO usuario (wallet, rol, nombre) VALUES ('GL1','grupo','G') RETURNING id", []);
const uo = await ins("INSERT INTO usuario (wallet, rol, nombre) VALUES ('GL2','grupo','Otro') RETURNING id", []);
const rs = await ins("INSERT INTO usuario (wallet, rol, nombre) VALUES ('GL3','admin','RS') RETURNING id", []);
const g = await ins("INSERT INTO grupo (usuario_id, nombre_organizacion, estado_habilitacion) VALUES ($1,'O','habilitado') RETURNING id", [ug.id]);
const camp = (estado, escrow) => ins("INSERT INTO campana (grupo_id, titulo, meta, presupuesto, estado, escrow_id) VALUES ($1,'C',1,1000,$2,$3) RETURNING id", [g.id, estado, escrow]);
const cEj = await camp("en_ejecucion", "CESC1");
const cFin = await camp("publicada", "CESC2");
const hito = (c, o, estado = "aprobado") => ins("INSERT INTO hito (campana_id, orden, descripcion, monto, estado) VALUES ($1,$2,'h',500,$3) RETURNING id", [c, o, estado]);
const h1 = await hito(cEj.id, 1);
const h2 = await hito(cEj.id, 2);
const hF = await hito(cFin.id, 1);
const hEv = await hito(cEj.id, 3, "evidencia_enviada");
await pg.query("INSERT INTO evidencia (hito_id, archivo_key, sha256, descripcion, cumple_privacidad) VALUES ($1,'k','abc123','Taller realizado',true)", [hEv.id]);
const row = async (sql, p) => (await pg.query(sql, p)).rows[0];

const res = [];
async function check(n, fn) { try { await fn(); res.push([true, n]); } catch (e) { res.push([false, `${n} -> ${e.message}`]); } }
async function rechaza(n, fn, re) {
  await check(n, async () => {
    try { await fn(); } catch (e) { if (re && !re.test(e.message)) throw new Error(`mensaje inesperado: ${e.message}`); return; }
    throw new Error("debía fallar");
  });
}

await check("índice base 0 por orden", async () => {
  if ((await datosHitoEscrow(client, h1.id)).indice !== 0) throw new Error("h1");
  if ((await datosHitoEscrow(client, h2.id)).indice !== 1) throw new Error("h2");
});
await check("evidencia para escrow: hash + descripción", async () => {
  const t = await evidenciaParaEscrow(client, hEv.id);
  if (t !== "sha256:abc123 | Taller realizado") throw new Error(t);
});
await rechaza("completar: otro grupo no puede", () => verificarCompletable(client, hEv.id, uo.id), /no encontrado/);
await rechaza("completar: exige evidencia enviada", () => verificarCompletable(client, h1.id, ug.id), /evidencia enviada/);
await check("completar: grupo dueño en en_ejecucion", () => verificarCompletable(client, hEv.id, ug.id));
await rechaza("no se libera sin campaña en_ejecucion", () => verificarLiberable(client, hF.id), /totalmente fondeada/);
await rechaza("no se libera sin que el grupo complete", () => verificarAprobable(client, h1.id), /aún no marcó/);
await rechaza("no se libera sin aprobar en escrow", async () => {
  await registrarPaso(client, h1.id, ACCION_COMPLETAR, "TXC1", ug.id);
  await verificarLiberable(client, h1.id);
}, /aprobación del hito/);
await check("registrarPaso idempotente", async () => {
  if ((await registrarPaso(client, h1.id, ACCION_COMPLETAR, "TXC1b", ug.id)) !== false) throw new Error("duplicó");
  const n = (await row("SELECT count(*)::int n FROM auditoria WHERE entidad_id=$1 AND accion LIKE 'completar_hito:%'", [h1.id])).n;
  if (n !== 1) throw new Error(`n=${n}`);
});
await check("liberable tras completar y aprobar", async () => {
  await registrarPaso(client, h1.id, ACCION_APROBAR, "TXA1", rs.id);
  await verificarLiberable(client, h1.id);
});
await rechaza("registrarLiberacion exige aprobado", () => registrarLiberacion(client, hEv.id, "TXR0", rs.id), /hito aprobado/);
await rechaza("registrarLiberacion exige en_ejecucion", () => registrarLiberacion(client, hF.id, "TXRF", rs.id), /totalmente fondeada/);
await check("liberar h1: hito liberado con hash, campaña sigue en_ejecucion", async () => {
  const r = await registrarLiberacion(client, h1.id, "TXR1", rs.id);
  if (r.yaLiberado || r.campanaCompletada) throw new Error(JSON.stringify(r));
  const h = await row("SELECT estado, release_tx_hash, liberado_en FROM hito WHERE id=$1", [h1.id]);
  if (h.estado !== "liberado" || h.release_tx_hash !== "TXR1" || !h.liberado_en) throw new Error("hito");
  if ((await row("SELECT estado FROM campana WHERE id=$1", [cEj.id])).estado !== "en_ejecucion") throw new Error("campaña");
});
await check("registrarLiberacion idempotente", async () => {
  const r = await registrarLiberacion(client, h1.id, "OTRO", rs.id);
  if (!r.yaLiberado) throw new Error("no idempotente");
  if ((await row("SELECT release_tx_hash FROM hito WHERE id=$1", [h1.id])).release_tx_hash !== "TXR1") throw new Error("hash cambió");
  if ((await row("SELECT count(*)::int n FROM auditoria WHERE entidad_id=$1 AND accion LIKE 'liberar_hito:%'", [h1.id])).n !== 1) throw new Error("auditoría duplicada");
});
await check("campaña completa solo tras el último hito", async () => {
  await pg.query("UPDATE hito SET estado='aprobado' WHERE id IN ($1,$2)", [h2.id, hEv.id]);
  const a = await registrarLiberacion(client, h2.id, "TXR2", rs.id);
  if (a.campanaCompletada) throw new Error("completó antes de tiempo");
  const b = await registrarLiberacion(client, hEv.id, "TXR3", rs.id);
  if (!b.campanaCompletada) throw new Error("no completó");
  if ((await row("SELECT estado FROM campana WHERE id=$1", [cEj.id])).estado !== "completada") throw new Error("estado");
  const hist = await row("SELECT estado_anterior, estado_nuevo FROM historial_estado WHERE campana_id=$1", [cEj.id]);
  if (hist.estado_anterior !== "en_ejecucion" || hist.estado_nuevo !== "completada") throw new Error("historial");
});

let fallos = 0;
for (const [ok, n] of res) { console.log(`${ok ? "OK  " : "FAIL"} ${n}`); if (!ok) fallos++; }
console.log(`\n${res.length - fallos}/${res.length} pruebas OK`);
process.exit(fallos ? 1 : 0);
