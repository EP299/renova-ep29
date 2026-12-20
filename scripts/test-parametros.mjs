import { PGlite } from "@electric-sql/pglite";
import { migrate, seed } from "./lib/db.mjs";
import { listarParametros, actualizarParametro } from "../src/lib/dominio/parametros.ts";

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
const valorDe = async (c) => (await db.query("SELECT valor FROM parametro WHERE clave=$1", [c])).rows[0]?.valor;
const nAud = async () => (await db.query("SELECT count(*)::int n FROM auditoria")).rows[0].n;

await check("listarParametros devuelve las 5 claves", async () => {
  const l = await listarParametros(client);
  eq(l.length, 5, "cantidad");
});
await check("actualizar presupuesto_minimo y auditar", async () => {
  const antes = await nAud();
  const r = await actualizarParametro(client, "presupuesto_minimo", "5000000", admin);
  eq(r.ok, true, "ok");
  eq(await valorDe("presupuesto_minimo"), "5000000", "valor");
  eq(await nAud(), antes + 1, "auditoria");
  const a = (await db.query("SELECT accion, usuario_id FROM auditoria ORDER BY fecha DESC LIMIT 1")).rows[0];
  eq(a.accion, "cambiar_parametro:presupuesto_minimo=5000000", "accion");
  eq(a.usuario_id, admin, "usuario");
});
await check("actualizar tasa con decimales", async () => {
  eq((await actualizarParametro(client, "tasa_cop_usdc", "4100.5", admin)).ok, true, "ok");
  eq(await valorDe("tasa_cop_usdc"), "4100.5", "valor");
});
await check("moneda COP aceptada", async () => {
  eq((await actualizarParametro(client, "moneda_referencia", "COP", admin)).ok, true, "ok");
});
await check("valores inválidos rechazados sin cambios ni auditoría", async () => {
  const antes = await nAud();
  const tasa = await valorDe("tasa_cop_usdc");
  const malos = [
    ["presupuesto_minimo", "999"], ["presupuesto_minimo", "1000000001"], ["presupuesto_minimo", "10.5"],
    ["presupuesto_minimo", "abc"], ["presupuesto_minimo", ""],
    ["tasa_cop_usdc", "0"], ["tasa_cop_usdc", "-1"], ["tasa_cop_usdc", "100001"],
    ["tasa_cop_usdc", "1.12345"], ["tasa_cop_usdc", "abc"],
    ["moneda_referencia", "USD"],
  ];
  for (const [c, v] of malos) eq((await actualizarParametro(client, c, v, admin)).ok, false, `${c}=${v}`);
  eq(await valorDe("tasa_cop_usdc"), tasa, "tasa intacta");
  eq(await nAud(), antes, "auditoria");
});
await check("días de alerta: entero entre 1 y 365, con auditoría", async () => {
  eq((await actualizarParametro(client, "dias_alerta_transito", "30", admin)).ok, true, "30 válido");
  eq(await valorDe("dias_alerta_transito"), "30", "valor");
  for (const mal of ["0", "366", "1.5", "-3", "abc", ""]) {
    eq((await actualizarParametro(client, "dias_alerta_validada", mal, admin)).ok, false, `rechaza ${mal}`);
  }
  eq(await valorDe("dias_alerta_validada"), "15", "sin cambios");
});
await check("clave desconocida rechazada", async () => {
  const antes = await nAud();
  eq((await actualizarParametro(client, "otra_clave", "1", admin)).ok, false, "ok");
  eq(await valorDe("otra_clave"), undefined, "no creada");
  eq(await nAud(), antes, "auditoria");
});

let fallos = 0;
for (const [ok, n] of resultados) { console.log(`${ok ? "OK  " : "FALLO"} ${n}`); if (!ok) fallos++; }
process.exit(fallos ? 1 : 0);
