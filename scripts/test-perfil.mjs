// Perfil público de la organización (issue #32): totales coherentes y sin datos personales.
import { PGlite } from "@electric-sql/pglite";
import { migrate, seed } from "./lib/db.mjs";
import { perfilOrganizacion } from "../src/lib/dominio/perfil.ts";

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
async function check(n, fn) { try { await fn(); resultados.push([true, n]); } catch (e) { resultados.push([false, `${n} -> ${e.message}`]); } }
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: esperado ${b}, obtenido ${a}`); };

await migrate(client);
await seed(client, { demo: true, env: ENV, warn: () => {} });
const grupoId = (await db.query("SELECT id FROM grupo LIMIT 1")).rows[0].id;
await db.query("UPDATE usuario SET contacto = 'secreto@privado.test' WHERE id = (SELECT usuario_id FROM grupo WHERE id = $1)", [grupoId]);
const crear = async (titulo, estado) => (await db.query(
  `INSERT INTO campana (grupo_id, titulo, descripcion, estado, meta, presupuesto, publicada_en)
   VALUES ($1, $2, 'd', $3, 10, 1000000, now()) RETURNING id`, [grupoId, titulo, estado])).rows[0].id;

await check("sin campañas públicas no hay perfil (borrador no cuenta)", async () => {
  await crear("Solo borrador", "borrador");
  eq(await perfilOrganizacion(client, grupoId), null, "perfil");
});
await check("id inválido o inexistente da null", async () => {
  eq(await perfilOrganizacion(client, "no-es-uuid"), null, "inválido");
  eq(await perfilOrganizacion(client, "00000000-0000-4000-8000-000000000000"), null, "inexistente");
});
let c1;
await check("con campañas públicas lista solo las públicas, sin los borradores", async () => {
  c1 = await crear("Campaña pública", "en_ejecucion");
  await crear("Cancelada", "cancelada");
  const p = await perfilOrganizacion(client, grupoId);
  eq(p.campanas.length, 1, "campañas");
  eq(p.campanas[0].titulo, "Campaña pública", "título");
});
await check("cuenta hitos liberados, evidencias aprobadas con privacidad y especie entregada", async () => {
  const donador = (await db.query("SELECT id FROM donador LIMIT 1")).rows[0]?.id;
  const h1 = (await db.query("INSERT INTO hito (campana_id, orden, descripcion, monto, estado) VALUES ($1,1,'h1',500000,'liberado') RETURNING id", [c1])).rows[0].id;
  await db.query("INSERT INTO hito (campana_id, orden, descripcion, monto, estado) VALUES ($1,2,'h2',500000,'pendiente')", [c1]);
  await db.query("INSERT INTO evidencia (hito_id, descripcion, archivo_key, estado, cumple_privacidad) VALUES ($1,'a','k1','aprobada',true),($1,'b','k2','aprobada',false),($1,'c','k3','enviada',true)", [h1]);
  if (donador) {
    await db.query("INSERT INTO donacion_especie (campana_id, donador_id, descripcion, categoria, cantidad, valor_estimado, estado) VALUES ($1,$2,'x','Otros',1,1000,'entregada'),($1,$2,'y','Otros',1,1000,'registrada')", [c1, donador]);
  }
  const p = await perfilOrganizacion(client, grupoId);
  eq(p.hitosLiberados, 1, "hitos liberados");
  eq(p.evidenciasAprobadas, 1, "evidencias");
  eq(p.donacionesEnEspecieEntregadas, donador ? 1 : 0, "especie");
});
await check("no expone contacto ni datos personales", async () => {
  const txt = JSON.stringify(await perfilOrganizacion(client, grupoId));
  if (txt.includes("secreto@privado.test")) throw new Error("expone el contacto");
  const llaves = Object.keys(await perfilOrganizacion(client, grupoId)).sort().join(",");
  eq(llaves, "actividades,campanas,donacionesEnEspecieEntregadas,evidenciasAprobadas,fotoId,habilitacion,hitosLiberados,id,motivo,nombre,wallet", "campos");
});
await check("un usuario inactivo no tiene perfil", async () => {
  await db.query("UPDATE usuario SET activo = false WHERE id = (SELECT usuario_id FROM grupo WHERE id = $1)", [grupoId]);
  eq(await perfilOrganizacion(client, grupoId), null, "inactivo");
});

const fallos = resultados.filter(([ok]) => !ok);
for (const [ok, n] of resultados) console.log(`${ok ? "OK  " : "FAIL"} ${n}`);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas pasan`);
await db.close();
process.exit(fallos.length ? 1 : 0);
