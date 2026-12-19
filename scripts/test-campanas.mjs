import { PGlite } from "@electric-sql/pglite";
import { migrate, seed } from "./lib/db.mjs";
import { crearBorrador, actualizarCampana, cambiarEstado, enviarARevision } from "../src/lib/dominio/campanas.ts";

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
const u = await ins("INSERT INTO usuario (wallet, rol, nombre) VALUES ('GU1','grupo','G') RETURNING id", []);
const rs = await ins("INSERT INTO usuario (wallet, rol, nombre) VALUES ('GU2','admin','RS') RETURNING id", []);
const g = await ins("INSERT INTO grupo (usuario_id, nombre_organizacion, estado_habilitacion) VALUES ($1,'Org','habilitado') RETURNING id", [u.id]);
const u3 = await ins("INSERT INTO usuario (wallet, rol, nombre) VALUES ('GU3','grupo','G3') RETURNING id", []);
const g3 = await ins("INSERT INTO grupo (usuario_id, nombre_organizacion) VALUES ($1,'Org3') RETURNING id", [u3.id]);
await client.query("INSERT INTO parametro (clave, valor) VALUES ('presupuesto_minimo','500000') ON CONFLICT (clave) DO NOTHING");

const OK = { titulo: "Huerta", descripcion: "d", meta: 10, presupuesto: 1000000, entregables: ["Informe"], hitos: [{ descripcion: "a", monto: 500000 }, { descripcion: "b", monto: 250000 }, { descripcion: "c", monto: 250000 }] };
const res = [];
async function check(n, fn) { try { await fn(); res.push([true, n]); } catch (e) { res.push([false, `${n} -> ${e.message}`]); } }
async function rechaza(n, fn, re) {
  await check(n, async () => {
    try { await fn(); } catch (e) { if (re && !re.test(e.message)) throw new Error(`mensaje inesperado: ${e.message}`); return; }
    throw new Error("debía fallar");
  });
}
const estado = async (id) => (await pg.query("SELECT estado FROM campana WHERE id=$1", [id])).rows[0].estado;

let id;
await check("crear borrador", async () => { id = await crearBorrador(client, g.id, OK, u.id); if ((await estado(id)) !== "borrador") throw new Error("estado"); });
await rechaza("grupo no habilitado no crea", () => crearBorrador(client, g3.id, OK, u3.id), /habilitada/);
await rechaza("grupo con sello revocado no crea campañas nuevas", async () => {
  await pg.query("UPDATE grupo SET estado_habilitacion='revocado' WHERE id=$1", [g.id]);
  try { await crearBorrador(client, g.id, OK, u.id); }
  finally { await pg.query("UPDATE grupo SET estado_habilitacion='habilitado' WHERE id=$1", [g.id]); }
}, /revocado/);
await check("editar borrador reemplaza hitos", async () => {
  await actualizarCampana(client, id, { ...OK, hitos: [{ descripcion: "x", monto: 1000000 }] });
  const n = (await pg.query("SELECT count(*)::int n FROM hito WHERE campana_id=$1", [id])).rows[0].n;
  if (n !== 1) throw new Error("hitos " + n);
});
await rechaza("suma de hitos distinta (faltan)", async () => {
  await actualizarCampana(client, id, { ...OK, hitos: [{ descripcion: "x", monto: 900000 }] });
  await cambiarEstado(client, id, "subida", "grupo", u.id);
}, /faltan \$100\.000/);
await rechaza("suma de hitos distinta (sobran)", async () => {
  await actualizarCampana(client, id, { ...OK, hitos: [{ descripcion: "x", monto: 1100000 }] });
  await cambiarEstado(client, id, "subida", "grupo", u.id);
}, /sobran \$100\.000/);
await rechaza("presupuesto bajo el mínimo", async () => {
  await actualizarCampana(client, id, { ...OK, presupuesto: 400000, hitos: [{ descripcion: "x", monto: 400000 }] });
  await cambiarEstado(client, id, "subida", "grupo", u.id);
}, /al menos \$500\.000/);
await rechaza("sin entregables", async () => {
  await actualizarCampana(client, id, { ...OK, entregables: [] });
  await cambiarEstado(client, id, "subida", "grupo", u.id);
}, /entregable/);
await check("subir válida", async () => { await actualizarCampana(client, id, OK); await cambiarEstado(client, id, "subida", "grupo", u.id); });
await check("subida → en_revision", () => cambiarEstado(client, id, "en_revision", "grupo", u.id));
await rechaza("editar bloqueado en en_revision", () => actualizarCampana(client, id, OK), /no se puede editar/);
await rechaza("transición inválida en_revision→borrador", () => cambiarEstado(client, id, "borrador", "grupo", u.id), /no permitida/);
await rechaza("grupo no puede aprobar", () => cambiarEstado(client, id, "aprobada", "grupo", u.id), /Solo/);
await rechaza("corregida exige comentario", () => cambiarEstado(client, id, "corregida", "rs", rs.id, "  "), /obligatorias/);
await rechaza("rechazada exige comentario", () => cambiarEstado(client, id, "rechazada", "rs", rs.id), /motivo/);
await check("RS devuelve con observación", () => cambiarEstado(client, id, "corregida", "rs", rs.id, "Detalla el hito 2"));
await check("editar en corregida", () => actualizarCampana(client, id, { ...OK, titulo: "Huerta v2" }));
await check("reenviar corregida→en_revision", () => enviarARevision(client, id, u.id));
await check("RS aprueba", async () => { await cambiarEstado(client, id, "aprobada", "rs", rs.id); if ((await estado(id)) !== "aprobada") throw new Error("estado"); });
await rechaza("aprobada no vuelve atrás", () => cambiarEstado(client, id, "en_revision", "grupo", u.id), /no permitida/);
await check("historial completo", async () => {
  const h = (await pg.query("SELECT estado_anterior a, estado_nuevo n, comentario c FROM historial_estado WHERE campana_id=$1 ORDER BY fecha, (estado_nuevo)", [id])).rows;
  const set = h.map((x) => `${x.a ?? "-"}>${x.n}`);
  for (const t of ["->borrador", "borrador>subida", "subida>en_revision", "en_revision>corregida", "corregida>en_revision", "en_revision>aprobada"])
    if (!set.includes(t)) throw new Error(`falta ${t}: ${set.join(", ")}`);
  if (!h.some((x) => x.c === "Detalla el hito 2")) throw new Error("falta comentario");
});
await check("enviarARevision desde borrador (2 pasos)", async () => {
  const id2 = await crearBorrador(client, g.id, OK, u.id);
  await enviarARevision(client, id2, u.id);
  if ((await estado(id2)) !== "en_revision") throw new Error("estado");
});

let fallos = 0;
for (const [ok, n] of res) { console.log(`${ok ? "OK  " : "FAIL"} ${n}`); if (!ok) fallos++; }
console.log(`\n${res.length - fallos}/${res.length} pruebas correctas`);
process.exit(fallos ? 1 : 0);
