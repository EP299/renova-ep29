import { PGlite } from "@electric-sql/pglite";
import { migrate, seed } from "./lib/db.mjs";
import { donadorDeUsuario, listarDonadores, cambiarVerificacion, puedeDonar } from "../src/lib/dominio/donadores.ts";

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
  try {
    await fn();
    resultados.push([true, nombre]);
  } catch (e) {
    resultados.push([false, `${nombre} -> ${e.message}`]);
  }
}
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: esperado ${b}, obtenido ${a}`); };

await migrate(client);
await seed(client, { demo: true, env: ENV, warn: () => {} });
const rs = (await db.query("SELECT id FROM usuario WHERE rol = 'admin'")).rows[0].id;
const uid = (await db.query(
  "INSERT INTO usuario (rol, wallet, nombre) VALUES ('donador', 'GDONADORTESTAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'Donante Uno') RETURNING id",
)).rows[0].id;
const did = (await db.query(
  "INSERT INTO donador (usuario_id, nombre_o_razon_social) VALUES ($1, 'Donante Uno') RETURNING id", [uid],
)).rows[0].id;
const estado = async () => (await db.query("SELECT estado_verificacion e FROM donador WHERE id=$1", [did])).rows[0].e;

await check("pendiente no puede donar", async () => {
  eq(await puedeDonar(client, uid), false, "puedeDonar");
  eq((await donadorDeUsuario(client, uid)).estado, "pendiente", "estado");
});
await check("es_fundacion solo no basta", async () => {
  await db.query("UPDATE donador SET es_fundacion=true WHERE id=$1", [did]);
  eq(await puedeDonar(client, uid), false, "puedeDonar");
  await db.query("UPDATE donador SET es_fundacion=false WHERE id=$1", [did]);
});
await check("listarDonadores filtra por estado", async () => {
  eq((await listarDonadores(client, "pendiente")).length, 1, "pendientes");
  eq((await listarDonadores(client, "verificado")).length, 0, "verificados");
});
await check("verificado puede donar y queda auditoría", async () => {
  await db.query("DELETE FROM auditoria");
  const r = await cambiarVerificacion(client, did, "verificado", rs);
  eq(r.ok, true, "ok");
  eq(await puedeDonar(client, uid), true, "puedeDonar");
  eq((await db.query("SELECT verificado_por v FROM donador WHERE id=$1", [did])).rows[0].v, rs, "verificado_por");
  eq((await db.query("SELECT count(*)::int n FROM auditoria WHERE accion='verificar_donador:verificado' AND entidad='donador' AND entidad_id=$1 AND usuario_id=$2", [did, rs])).rows[0].n, 1, "auditoría");
});
await check("rechazado exige comentario", async () => {
  eq((await cambiarVerificacion(client, did, "rechazado", rs)).ok, false, "sin comentario");
  eq((await cambiarVerificacion(client, did, "rechazado", rs, "corto")).ok, true, "5 caracteres");
  await cambiarVerificacion(client, did, "verificado", rs);
  eq((await cambiarVerificacion(client, did, "rechazado", rs, "x".repeat(301))).ok, false, "301");
  eq(await estado(), "verificado", "sin cambios tras error");
});
await check("rechazado no puede donar", async () => {
  const r = await cambiarVerificacion(client, did, "rechazado", rs, "Documentación inválida");
  eq(r.ok, true, "ok");
  eq(await estado(), "rechazado", "estado");
  eq(await puedeDonar(client, uid), false, "puedeDonar");
});
await check("donador inexistente falla limpio y sin auditoría", async () => {
  const antes = (await db.query("SELECT count(*)::int n FROM auditoria")).rows[0].n;
  const r = await cambiarVerificacion(client, "00000000-0000-0000-0000-000000000000", "verificado", rs);
  eq(r.ok, false, "ok");
  eq((await db.query("SELECT count(*)::int n FROM auditoria")).rows[0].n, antes, "auditoría");
});
await check("usuario sin donador no puede donar", async () => {
  eq(await puedeDonar(client, rs), false, "puedeDonar");
  eq(await donadorDeUsuario(client, rs), null, "donador");
});

let fallos = 0;
for (const [ok, msg] of resultados) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${msg}`);
  if (!ok) fallos++;
}
console.log(`\n${resultados.length - fallos}/${resultados.length} pruebas OK`);
await db.close();
process.exit(fallos ? 1 : 0);
