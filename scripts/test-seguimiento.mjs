import { PGlite } from "@electric-sql/pglite";
import { migrate, seed } from "./lib/db.mjs";
import { seguimientoDonaciones, transparenciaCampana, movimientosSeguimiento } from "../src/lib/dominio/transparencia.ts";
import { aCsv } from "../src/lib/csv.ts";
import { bandejaPendientes } from "../src/lib/dominio/bandeja.ts";

const db = new PGlite();
const client = {
  async query(sql, params) {
    if (params && params.length) return db.query(sql, params);
    const res = await db.exec(sql);
    return res[res.length - 1] ?? { rows: [] };
  },
};
const ENV = {
  SEED_ADMIN_WALLET: "GTESTADMINAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  SEED_RS_WALLET: "GTESTRSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  SEED_GRUPO_WALLET: "GTESTGRUPOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
};
const resultados = [];
async function check(nombre, fn) {
  try { await fn(); resultados.push([true, nombre]); } catch (e) { resultados.push([false, `${nombre} -> ${e.message}`]); }
}
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: esperado ${b}, obtenido ${a}`); };

await migrate(client);
await seed(client, { demo: true, env: ENV, warn: () => {} });
const grupoId = (await db.query("SELECT id FROM grupo LIMIT 1")).rows[0].id;
const donante = async (wallet, nombre, est = "verificado") => {
  const u = (await db.query("INSERT INTO usuario (rol, wallet, nombre) VALUES ('donador', $1, $2) RETURNING id", [wallet, nombre])).rows[0].id;
  return (await db.query("INSERT INTO donador (usuario_id, nombre_o_razon_social, estado_verificacion) VALUES ($1, $2, $3) RETURNING id", [u, nombre, est])).rows[0].id;
};
const A = await donante("GDONANTEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "Donante A");
const B = await donante("GDONANTEBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB", "Donante B");
await donante("GDONANTECCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC", "Donante C", "pendiente");
const campana = async (estado, tasa, titulo, escrow = "CESC") => (await db.query(
  `INSERT INTO campana (grupo_id, titulo, descripcion, meta, presupuesto, estado, escrow_id, tasa_cop_usdc)
   VALUES ($1,$2,'d',1000000,1000000,$3,$4,$5) RETURNING id`, [grupoId, titulo, estado, escrow, tasa])).rows[0].id;
const hito = (cid, o, m, e) => db.query("INSERT INTO hito (campana_id, orden, descripcion, monto, estado) VALUES ($1,$2,'h',$3,$4)", [cid, o, m, e]);
let n = 0;
const aporte = (cid, d, usdc, estado = "confirmado") => db.query("INSERT INTO aporte (campana_id, donador_id, monto_usdc, tx_hash, estado) VALUES ($1,$2,$3,$4,$5)", [cid, d, usdc, `TX${++n}`, estado]);

const c1 = await campana("en_ejecucion", 4000, "Uno");
await hito(c1, 1, 400000, "liberado"); await hito(c1, 2, 600000, "aprobado");
await aporte(c1, A, 100); await aporte(c1, B, 50); await aporte(c1, A, 7, "pendiente");
const c2 = await campana("publicada", 4000, "Dos");
await hito(c2, 1, 1000000, "pendiente");
await aporte(c2, A, 20);
const c3 = await campana("publicada", null, "Sin tasa");
await hito(c3, 1, 1000000, "liberado");
await aporte(c3, B, 30);
const priv = await campana("aprobada", 4000, "No pública");
await aporte(priv, B, 999);

await check("totales de RS = suma de la vista pública de cada campaña", async () => {
  const s = await seguimientoDonaciones(client);
  eq(s.campanas.length, 3, "solo campañas públicas");
  let rec = 0, lib = 0, pen = 0;
  for (const f of s.campanas) {
    const t = await transparenciaCampana(client, f.id);
    eq(f.recibido, t.recibido, `recibido ${f.titulo}`);
    eq(f.liberado, t.liberado, `liberado ${f.titulo}`);
    eq(f.pendiente, t.pendiente, `pendiente ${f.titulo}`);
    rec += t.recibido; lib += t.liberado ?? 0; pen += t.pendiente ?? 0;
  }
  eq(s.totales.recibido, rec, "total recibido");
  eq(s.totales.liberado, lib, "total liberado");
  eq(s.totales.pendiente, pen, "total pendiente");
});
await check("valores concretos: recibido 200, liberado 100, pendiente 70", async () => {
  const s = await seguimientoDonaciones(client);
  eq(s.totales.recibido, 200, "recibido (100+50+20+30, sin pendientes ni campañas no públicas)");
  eq(s.totales.liberado, 100, "liberado c1 = 400000/4000");
  eq(s.totales.pendiente, 70, "pendiente: c1 = 150-100 y c2 = 20-0");
});
await check("campañas sin tasa se cuentan aparte y no inflan liberado", async () => {
  const s = await seguimientoDonaciones(client);
  eq(s.totales.sinTasa, 1, "sinTasa");
  eq(s.campanas.find((c) => c.titulo === "Sin tasa").liberado, null, "liberado null");
});
await check("por donador: suma solo aportes confirmados de campañas públicas", async () => {
  const s = await seguimientoDonaciones(client);
  const a = s.donadores.find((d) => d.donador === "Donante A");
  eq(a.total, 120, "A: 100 + 20 (sin el pendiente de 7)");
  eq(a.aportes, 2, "aportes A"); eq(a.campanas, 2, "campañas A");
  const b = s.donadores.find((d) => d.donador === "Donante B");
  eq(b.total, 80, "B: 50 + 30 (sin los 999 de la campaña no pública)");
  eq(s.donadores.some((d) => d.donador === "Donante C"), false, "sin aportes no aparece");
  eq(s.donadores[0].donador, "Donante A", "ordenado por total desc");
});
await check("bandeja: cuenta lo que espera acción de RS", async () => {
  await db.query("UPDATE grupo SET estado_habilitacion = 'listo' WHERE id = $1", [grupoId]);
  await hito(c2, 2, 1, "evidencia_enviada");
  const p = Object.fromEntries((await bandejaPendientes(client)).map((x) => [x.clave, x.cantidad]));
  eq(p.habilitaciones, 1, "habilitaciones");
  eq(p.publicar, 1, "aprobadas por publicar");
  eq(p.liberar, 1, "hito aprobado de campaña en ejecución con escrow");
  eq(p.evidencias, 1, "evidencia por revisar");
  eq(p.donadores, 1, "donador pendiente");
  eq(p.certificados, 5, "aportes confirmados sin certificado (100, 50, 20, 30 y 999)");
});

await check("CSV: una fila por aporte confirmado y por liberación, solo de campañas públicas", async () => {
  const m = await movimientosSeguimiento(client);
  const ap = m.filter((x) => x.tipo === "aporte"), li = m.filter((x) => x.tipo === "liberacion");
  eq(ap.length, 4, "aportes confirmados de campañas públicas (100, 50, 20, 30)");
  eq(li.length, 2, "hitos liberados (c1 y c3)");
  eq(ap.reduce((s, x) => s + x.monto, 0), 200, "suma de aportes = total recibido");
  eq(m.some((x) => x.campana === "No pública"), false, "sin campañas no públicas");
  eq(li.find((x) => x.campana === "Uno").monto, 100, "400000 COP / 4000");
  eq(li.find((x) => x.campana === "Sin tasa").moneda, "COP", "sin tasa se queda en COP");
});
await check("CSV: escapa comillas y comas, neutraliza fórmulas y lleva BOM", async () => {
  const t = aCsv(["a", "b"], [['=HYPERLINK("x")', 'dice "hola", ok'], ["+1", null], ["Normal", 2.5]]);
  eq(t.startsWith("\uFEFFa,b\r\n"), true, "BOM y encabezado");
  eq(t.includes("\"'=HYPERLINK(\"\"x\"\")\""), true, "fórmula neutralizada y comillas duplicadas");
  eq(t.includes('"dice ""hola"", ok"'), true, "comas y comillas");
  eq(t.includes("'+1,\r\n"), true, "+ neutralizado y null vacío");
  eq(t.includes("Normal,2.5\r\n"), true, "fila normal");
});

const fallos = resultados.filter(([ok]) => !ok);
for (const [ok, nom] of resultados) console.log(`${ok ? "OK  " : "FAIL"} ${nom}`);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas pasan`);
await db.close();
process.exit(fallos.length ? 1 : 0);
