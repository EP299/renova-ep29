import { PGlite } from "@electric-sql/pglite";
import { migrate, seed } from "./lib/db.mjs";
import { marcarCurso, progresoDeGrupo, listarGruposConProgreso, recalcularTodos, contarListos, historialGrupo, crearCurso, cambiarActivoCurso } from "../src/lib/dominio/cursos.ts";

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
const gid = (await db.query("SELECT id FROM grupo LIMIT 1")).rows[0].id;
const cursos = (await db.query("SELECT id FROM curso ORDER BY orden")).rows.map((r) => r.id);
const estado = async () => (await db.query("SELECT estado_habilitacion e FROM grupo WHERE id = $1", [gid])).rows[0].e;

await check("demo: 2 de 3 y en_formacion", async () => {
  const p = await progresoDeGrupo(client, gid);
  eq(p.completados, 2, "completados");
  eq(p.estado, "en_formacion", "estado");
});
await check("marcar el 3.º pasa a listo", async () => {
  const r = await marcarCurso(client, gid, cursos[2], rs, true);
  eq(r.ok, true, "ok");
  eq(await estado(), "listo", "estado");
  const f = (await db.query("SELECT fecha, marcado_por FROM progreso_curso WHERE grupo_id=$1 AND curso_id=$2", [gid, cursos[2]])).rows[0];
  eq(f.marcado_por, rs, "marcado_por");
  if (!f.fecha) throw new Error("sin fecha");
});
await check("desmarcar vuelve a en_formacion", async () => {
  await marcarCurso(client, gid, cursos[0], rs, false);
  eq(await estado(), "en_formacion", "estado");
});
await check("listarGruposConProgreso", async () => {
  const l = await listarGruposConProgreso(client);
  eq(l.length, 1, "grupos");
  eq(l[0].completados, 2, "completados");
  eq(l[0].total, 3, "total");
});
await check("habilitado no se toca", async () => {
  await db.query("UPDATE grupo SET estado_habilitacion='habilitado' WHERE id=$1", [gid]);
  await marcarCurso(client, gid, cursos[0], rs, true);
  await marcarCurso(client, gid, cursos[1], rs, false);
  eq(await estado(), "habilitado", "estado");
});
await check("revocado no se toca", async () => {
  await db.query("UPDATE grupo SET estado_habilitacion='revocado' WHERE id=$1", [gid]);
  await marcarCurso(client, gid, cursos[1], rs, true);
  eq(await estado(), "revocado", "estado");
});
await check("grupo inexistente falla limpio", async () => {
  const r = await marcarCurso(client, "00000000-0000-0000-0000-000000000000", cursos[0], rs, true);
  eq(r.ok, false, "ok");
});
await check("curso inexistente falla limpio", async () => {
  const r = await marcarCurso(client, gid, "00000000-0000-0000-0000-000000000000", rs, true);
  eq(r.ok, false, "ok");
});

// --- Nuevas pruebas: auditoría, contarListos, recalcularTodos, catálogo ---
await check("marcarCurso escribe auditoría", async () => {
  await db.query("UPDATE grupo SET estado_habilitacion='en_formacion' WHERE id=$1", [gid]);
  await db.query("DELETE FROM auditoria");
  await marcarCurso(client, gid, cursos[0], rs, false);
  await marcarCurso(client, gid, cursos[0], rs, true);
  const h = await historialGrupo(client, gid, 10);
  eq(h.length, 2, "entradas");
  const acc = h.map((x) => x.accion).sort().join("|");
  if (!acc.startsWith("desmarcar_curso:") || !acc.includes("|marcar_curso:")) throw new Error(acc);
  eq((await db.query("SELECT count(*)::int n FROM auditoria WHERE entidad='grupo' AND entidad_id=$1 AND usuario_id=$2", [gid, rs])).rows[0].n, 2, "filas");
});
await check("contarListos", async () => {
  await db.query("UPDATE grupo SET estado_habilitacion='en_formacion' WHERE id=$1", [gid]);
  eq(await contarListos(client), 0, "0");
  await db.query("UPDATE grupo SET estado_habilitacion='listo' WHERE id=$1", [gid]);
  eq(await contarListos(client), 1, "1");
});
await check("recalcularTodos: desactivar curso pendiente deja listo", async () => {
  await db.query("UPDATE grupo SET estado_habilitacion='en_formacion' WHERE id=$1", [gid]);
  await db.query("UPDATE progreso_curso SET completado=false WHERE grupo_id=$1 AND curso_id=$2", [gid, cursos[2]]);
  await db.query("UPDATE progreso_curso SET completado=true WHERE grupo_id=$1 AND curso_id<>$2", [gid, cursos[2]]);
  await recalcularTodos(client);
  eq(await estado(), "en_formacion", "sigue en formación");
  const r = await cambiarActivoCurso(client, rs, cursos[2], false);
  eq(r.ok, true, "ok");
  eq(await estado(), "listo", "listo");
});
await check("recalcularTodos: crear curso devuelve a en_formacion, con auditoría", async () => {
  const r = await crearCurso(client, rs, "Curso nuevo de prueba");
  eq(r.ok, true, "ok");
  eq(await estado(), "en_formacion", "en_formacion");
  eq((await db.query("SELECT count(*)::int n FROM auditoria WHERE accion='crear_curso:Curso nuevo de prueba'")).rows[0].n, 1, "auditoría");
  eq((await crearCurso(client, rs, "curso NUEVO de prueba")).ok, false, "duplicado");
  eq((await crearCurso(client, rs, "ab")).ok, false, "corto");
});
await check("recalcularTodos no toca habilitado/revocado", async () => {
  await db.query("UPDATE grupo SET estado_habilitacion='habilitado' WHERE id=$1", [gid]);
  await recalcularTodos(client);
  eq(await estado(), "habilitado", "habilitado");
  await db.query("UPDATE grupo SET estado_habilitacion='revocado' WHERE id=$1", [gid]);
  await recalcularTodos(client);
  eq(await estado(), "revocado", "revocado");
});

let fallos = 0;
for (const [ok, msg] of resultados) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${msg}`);
  if (!ok) fallos++;
}
console.log(`\n${resultados.length - fallos}/${resultados.length} pruebas OK`);
await db.close();
process.exit(fallos ? 1 : 0);
