import { PGlite } from "@electric-sql/pglite";
import { migrate, seed, upsertUsuario } from "./lib/db.mjs";

const db = new PGlite();
const client = {
  async query(sql, params) {
    if (params && params.length) return db.query(sql, params);
    const res = await db.exec(sql);
    return res[res.length - 1] ?? { rows: [] };
  },
};

const TABLAS = [
  "usuario", "grupo", "curso", "progreso_curso", "sello", "campana", "historial_estado",
  "entregable", "hito", "evidencia", "donador", "aporte", "atribucion",
  "certificado_donacion", "auditoria", "parametro", "portafolio", "diagnostico", "donacion_especie", "movimiento_custodia", "ancla_especie",
];

const resultados = [];
async function check(nombre, fn) {
  try {
    await fn();
    resultados.push([true, nombre]);
  } catch (e) {
    resultados.push([false, `${nombre} -> ${e.message}`]);
  }
}
async function debeFallar(nombre, codigo, sql, params) {
  await check(nombre, async () => {
    try {
      await db.query(sql, params);
    } catch (e) {
      if (e.code !== codigo) throw new Error(`código ${e.code}, se esperaba ${codigo}`);
      return;
    }
    throw new Error("la sentencia debía fallar y no falló");
  });
}
const ENV = {
  SEED_ADMIN_WALLET: "GTESTADMINAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  SEED_RS_WALLET: "GTESTRSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  SEED_GRUPO_WALLET: "GTESTGRUPOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
};
const count = async (t) => Number((await db.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n);
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: esperado ${b}, obtenido ${a}`); };

await check("migrate", () => migrate(client));
await check("migrate idempotente", async () => {
  const n = await migrate(client);
  eq(n.length, 0, "migraciones reaplicadas");
});
await check("seed (1ª vez)", () => seed(client, { demo: false, env: ENV }));
await check("seed (2ª vez, idempotente)", () => seed(client, { demo: false, env: ENV }));

await check("existen las 19 tablas", async () => {
  const { rows } = await db.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'",
  );
  const nombres = new Set(rows.map((r) => r.table_name));
  const faltan = TABLAS.filter((t) => !nombres.has(t));
  if (faltan.length) throw new Error(`faltan: ${faltan.join(", ")}`);
});
await check("3 cursos", async () => eq(await count("curso"), 3, "cursos"));
await check("5 parametros (3 base + 2 umbrales de alerta de especie)", async () => eq(await count("parametro"), 5, "parametros"));
await check("2 usuarios", async () => eq(await count("usuario"), 2, "usuarios"));

await check("seed demo idempotente", async () => {
  await seed(client, { demo: true, env: ENV });
  await seed(client, { demo: true, env: ENV });
  eq(await count("grupo"), 1, "grupos");
  eq(await count("progreso_curso"), 3, "progreso");
  eq((await db.query("SELECT count(*)::int n FROM progreso_curso WHERE completado")).rows[0].n, 2, "completados");
});

const gid = (await db.query("SELECT id FROM grupo LIMIT 1")).rows[0].id;
const cam = (
  await db.query(
    "INSERT INTO campana (grupo_id, titulo, meta, presupuesto) VALUES ($1,'t',1000,1000) RETURNING id",
    [gid],
  )
).rows[0].id;
await db.query("INSERT INTO hito (campana_id, orden, descripcion, monto) VALUES ($1,1,'h',100)", [cam]);
const dn = (
  await db.query("INSERT INTO usuario (rol, wallet, nombre) VALUES ('donador','W_DON','d') RETURNING id")
).rows[0].id;
const dnId = (
  await db.query("INSERT INTO donador (usuario_id, nombre_o_razon_social) VALUES ($1,'d') RETURNING id", [dn])
).rows[0].id;
await db.query("INSERT INTO aporte (campana_id, donador_id, monto_usdc, tx_hash) VALUES ($1,$2,5,'TX1')", [cam, dnId]);

await debeFallar("wallet duplicada falla", "23505", "INSERT INTO usuario (rol, wallet, nombre) VALUES ('rs','GTESTADMINAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA','x')");
await debeFallar("estado invalido en campana falla", "23514", "UPDATE campana SET estado = 'inventado' WHERE id = $1", [cam]);
await check("estado 'descartada' es aceptado", async () => {
  await db.query("UPDATE campana SET estado = 'descartada' WHERE id = $1", [cam]);
  await db.query("UPDATE campana SET estado = 'borrador' WHERE id = $1", [cam]);
});
await check("tasa_cop_usdc se puede fijar mientras no hay escrow", async () => {
  await db.query("UPDATE campana SET tasa_cop_usdc = 4000 WHERE id = $1", [cam]);
  await db.query("UPDATE campana SET tasa_cop_usdc = 4100 WHERE id = $1", [cam]);
});
await check("escrow_id + tasa en el mismo UPDATE es válido (registrarEscrow)", async () => {
  await db.query("UPDATE campana SET escrow_id = 'CESCROWTASA', tasa_cop_usdc = 4200 WHERE id = $1", [cam]);
});
await debeFallar("tasa_cop_usdc no cambia con escrow_id", "23514", "UPDATE campana SET tasa_cop_usdc = 5000 WHERE id = $1", [cam]);
await check("otras columnas siguen editables con escrow_id y la tasa se conserva", async () => {
  await db.query("UPDATE campana SET titulo = 'otro', tasa_cop_usdc = 4200 WHERE id = $1", [cam]);
  eq(Number((await db.query("SELECT tasa_cop_usdc t FROM campana WHERE id = $1", [cam])).rows[0].t), 4200, "tasa");
});
await check("campana tiene plazo_financiacion y tasa_cop_usdc", async () => {
  const { rows } = await db.query("SELECT column_name FROM information_schema.columns WHERE table_name='campana' AND column_name IN ('plazo_financiacion','tasa_cop_usdc')");
  eq(rows.length, 2, "columnas");
});
await debeFallar("hito con monto <= 0 falla", "23514", "INSERT INTO hito (campana_id, orden, descripcion, monto) VALUES ($1,2,'h',0)", [cam]);
await debeFallar("hito con orden duplicado falla", "23505", "INSERT INTO hito (campana_id, orden, descripcion, monto) VALUES ($1,1,'h',10)", [cam]);
await debeFallar("aporte con tx_hash duplicado falla", "23505", "INSERT INTO aporte (campana_id, donador_id, monto_usdc, tx_hash) VALUES ($1,$2,1,'TX1')", [cam, dnId]);
await debeFallar("violacion de FK falla", "23503", "INSERT INTO campana (grupo_id, titulo, meta, presupuesto) VALUES (gen_random_uuid(),'t',1,1)");

await check("seed sin env no crea admin/rs y avisa", async () => {
  const db2 = new PGlite();
  const c2 = { async query(sql, p) { if (p && p.length) return db2.query(sql, p); const r = await db2.exec(sql); return r[r.length - 1] ?? { rows: [] }; } };
  await migrate(c2);
  const avisos = [];
  await seed(c2, { demo: true, env: {}, warn: (m) => avisos.push(m) });
  const n = (await db2.query("SELECT count(*)::int AS n FROM usuario")).rows[0].n;
  eq(n, 0, "usuarios");
  eq(avisos.length, 3, "avisos");
  eq((await db2.query("SELECT count(*)::int AS n FROM curso")).rows[0].n, 3, "cursos");
  await db2.close();
});
await check("misma wallet para admin y rs: un solo usuario admin, seed no falla", async () => {
  const db3 = new PGlite();
  const c3 = { async query(sql, p) { if (p && p.length) return db3.query(sql, p); const r = await db3.exec(sql); return r[r.length - 1] ?? { rows: [] }; } };
  await migrate(c3);
  const W = "GSAMEWALLETAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  const avisos = [];
  const env = { SEED_ADMIN_WALLET: W, SEED_RS_WALLET: W, SEED_GRUPO_WALLET: "GGRUPOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" };
  await seed(c3, { demo: true, env, warn: (m) => avisos.push(m) });
  await seed(c3, { demo: true, env, warn: (m) => avisos.push(m) });
  const r = (await db3.query("SELECT rol FROM usuario WHERE wallet = $1", [W])).rows;
  eq(r.length, 1, "usuarios con esa wallet");
  eq(r[0].rol, "admin", "rol");
  eq((await db3.query("SELECT count(*)::int AS n FROM curso")).rows[0].n, 3, "cursos");
  await db3.close();
});
await check("upsertUsuario con rol distinto lanza error", async () => {
  try {
    await upsertUsuario(client, "rs", ENV.SEED_ADMIN_WALLET, "x");
  } catch {
    return;
  }
  throw new Error("no lanzó");
});

let fallos = 0;
for (const [ok, msg] of resultados) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${msg}`);
  if (!ok) fallos++;
}
console.log(`\n${resultados.length - fallos}/${resultados.length} pruebas OK`);
await db.close();
process.exit(fallos ? 1 : 0);
