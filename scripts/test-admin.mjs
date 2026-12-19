import { PGlite } from "@electric-sql/pglite";
import { migrate, seed } from "./lib/db.mjs";
import { cambiarActivo, cambiarRol, listarUsuarios, listarAuditoria } from "../src/lib/dominio/admin.ts";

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
const admin = (await db.query("SELECT id FROM usuario WHERE rol = 'admin'")).rows[0].id;
const otro = (await db.query("SELECT id FROM usuario WHERE rol <> 'admin' LIMIT 1")).rows[0].id;
const rolDe = async (id) => (await db.query("SELECT rol FROM usuario WHERE id=$1", [id])).rows[0].rol;
const activoDe = async (id) => (await db.query("SELECT activo FROM usuario WHERE id=$1", [id])).rows[0].activo;
const nAud = async () => (await db.query("SELECT count(*)::int n FROM auditoria")).rows[0].n;

await check("listarUsuarios", async () => {
  const l = await listarUsuarios(client);
  if (l.length < 2) throw new Error("pocos usuarios");
});
await check("desactivar otro usuario y auditar", async () => {
  const r = await cambiarActivo(client, admin, otro, false);
  eq(r.ok, true, "ok");
  eq(await activoDe(otro), false, "activo");
  eq(await nAud(), 1, "auditoria");
});
await check("reactivar", async () => {
  eq((await cambiarActivo(client, admin, otro, true)).ok, true, "ok");
  eq(await activoDe(otro), true, "activo");
});
await check("no desactivarse a sí mismo", async () => {
  eq((await cambiarActivo(client, admin, admin, false)).ok, false, "ok");
  eq(await activoDe(admin), true, "activo");
});
await check("no desactivar al último admin activo", async () => {
  const otroActor = otro; // actor distinto al admin objetivo
  eq((await cambiarActivo(client, otroActor, admin, false)).ok, false, "ok");
  eq(await activoDe(admin), true, "activo");
});
await check("no quitar rol al último admin", async () => {
  eq((await cambiarRol(client, otro, admin, "rs")).ok, false, "ok");
  eq(await rolDe(admin), "admin", "rol");
});
await check("rol inválido rechazado", async () => {
  eq((await cambiarRol(client, admin, otro, "root")).ok, false, "ok");
});
await check("cambiar rol y auditar", async () => {
  const antes = await nAud();
  eq((await cambiarRol(client, admin, otro, "donador")).ok, true, "ok");
  eq(await rolDe(otro), "donador", "rol");
  eq(await nAud(), antes + 1, "auditoria");
});
await check("con dos admins se puede degradar uno", async () => {
  await cambiarRol(client, admin, otro, "admin");
  eq((await cambiarRol(client, admin, otro, "rs")).ok, true, "ok");
});
await check("listarAuditoria", async () => {
  const l = await listarAuditoria(client, 100);
  if (l.length < 3) throw new Error("pocas filas");
  if (!l.some((f) => f.accion.startsWith("cambiar_rol:"))) throw new Error("sin cambiar_rol");
});

let fallos = 0;
for (const [ok, n] of resultados) { console.log(`${ok ? "OK  " : "FALLO"} ${n}`); if (!ok) fallos++; }
process.exit(fallos ? 1 : 0);
