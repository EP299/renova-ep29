import { PGlite } from "@electric-sql/pglite";
import { migrate } from "./lib/db.mjs";
import { armarHitosEscrow, armarDeployEscrow, cargarCampanaEscrow, registrarEscrow } from "../src/lib/dominio/escrow.ts";
import { crearBorrador, enviarARevision, cambiarEstado, publicarCampana } from "../src/lib/dominio/campanas.ts";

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
const u = await ins("INSERT INTO usuario (wallet, rol, nombre) VALUES ('GGRUPO','grupo','G') RETURNING id", []);
const rs = await ins("INSERT INTO usuario (wallet, rol, nombre) VALUES ('GRS','admin','RS') RETURNING id", []);
const g = await ins("INSERT INTO grupo (usuario_id, nombre_organizacion, estado_habilitacion) VALUES ($1,'Org','habilitado') RETURNING id", [u.id]);
await client.query("INSERT INTO parametro (clave, valor) VALUES ('presupuesto_minimo','500000') ON CONFLICT (clave) DO NOTHING");
await client.query("INSERT INTO parametro (clave, valor) VALUES ('tasa_cop_usdc','4000') ON CONFLICT (clave) DO NOTHING");

const res = [];
async function check(n, fn) { try { await fn(); res.push([true, n]); } catch (e) { res.push([false, `${n} -> ${e.message}`]); } }
async function rechaza(n, fn, re) {
  await check(n, async () => {
    try { await fn(); } catch (e) { if (re && !re.test(e.message)) throw new Error(`mensaje inesperado: ${e.message}`); return; }
    throw new Error("debía fallar");
  });
}
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m ?? ""} esperado ${b}, obtuvo ${a}`); };
const units = (xs) => xs.reduce((a, x) => a + Math.round(x.amount * 1e7), 0);

// --- armarHitosEscrow (pura)
await check("tasa 4000 exacta", () => {
  const r = armarHitosEscrow([{ descripcion: "a", monto: 500000 }, { descripcion: "b", monto: 500000 }], 1000000, 4000);
  eq(r[0].amount, 125); eq(r[1].amount, 125);
});
await check("suma igual al total con redondeo en el último", () => {
  const hitos = [{ descripcion: "a", monto: 100000 }, { descripcion: "b", monto: 100000 }, { descripcion: "c", monto: 100000 }];
  const r = armarHitosEscrow(hitos, 300000, 3);
  eq(units(r), Math.round((300000 / 3) * 1e7), "suma");
  eq(r[0].amount, r[1].amount, "primeros iguales");
  if (r[2].amount === r[0].amount) { /* puede coincidir; se valida la suma */ }
});
await check("redondeo se absorbe en el último hito (tasa con decimales)", () => {
  const hitos = [{ descripcion: "a", monto: 1 }, { descripcion: "b", monto: 1 }, { descripcion: "c", monto: 1 }];
  const r = armarHitosEscrow(hitos, 3, 3); // 1/3 = 0.3333333 cada uno; total 1.0000000
  eq(units(r), 1e7, "suma");
  eq(r[0].amount, 0.3333333); eq(r[2].amount, 0.3333334, "último");
});
await check("un solo hito toma el total", () => eq(armarHitosEscrow([{ descripcion: "a", monto: 10000 }], 10000, 4000)[0].amount, 2.5));
await rechaza("tasa cero", async () => armarHitosEscrow([{ descripcion: "a", monto: 1 }], 1, 0), /tasa/);
await rechaza("tasa negativa", async () => armarHitosEscrow([{ descripcion: "a", monto: 1 }], 1, -5), /tasa/);
await rechaza("tasa NaN", async () => armarHitosEscrow([{ descripcion: "a", monto: 1 }], 1, NaN), /tasa/);
await rechaza("sin hitos", async () => armarHitosEscrow([], 1, 4000), /hitos/);
await rechaza("más de 50 hitos", async () => armarHitosEscrow(Array.from({ length: 51 }, () => ({ descripcion: "a", monto: 1 })), 51, 1), /50/);
await rechaza("monto de hito inválido", async () => armarHitosEscrow([{ descripcion: "a", monto: 0 }], 1, 4000), /monto/);

// --- BD
const OK = { titulo: "Huerta", descripcion: "d", meta: 10, presupuesto: 1000000, entregables: ["Informe"], hitos: [{ descripcion: "a", monto: 500000 }, { descripcion: "b", monto: 250000 }, { descripcion: "c", monto: 250000 }] };
const estado = async (id) => (await pg.query("SELECT * FROM campana WHERE id=$1", [id])).rows[0];
const id = await crearBorrador(client, g.id, OK, u.id);
await enviarARevision(client, id, u.id);

await check("cargarCampanaEscrow usa tasa del parámetro y wallet del grupo", async () => {
  const c = await cargarCampanaEscrow(client, id);
  eq(c.tasa, 4000); eq(c.grupoWallet, "GGRUPO"); eq(c.hitos.length, 3);
});
await check("payload de deploy: roles RS, receptor grupo, suma exacta, fee 0", async () => {
  const p = armarDeployEscrow(await cargarCampanaEscrow(client, id), "GRS");
  eq(p.signer, "GRS"); eq(p.roles.approver, "GRS"); eq(p.roles.releaseSigner, "GRS"); eq(p.roles.disputeResolver, "GRS");
  eq(p.roles.platformAddress, "GRS"); eq(p.roles.serviceProvider, "GGRUPO"); eq(p.platformFee, 0);
  eq(p.trustline.symbol, "USDC"); eq(p.milestones.every((m) => m.receiver === "GGRUPO"), true, "receiver");
  eq(units(p.milestones), 250 * 1e7, "total");
});
await rechaza("falla de TW: sin registrar, la campaña sigue en revisión", async () => {
  // No se llama a registrarEscrow (el endpoint solo registra tras crear el escrow).
  const c = await estado(id);
  eq(c.estado, "en_revision"); eq(c.escrow_id, null);
  throw new Error("ok-esperado");
}, /ok-esperado/);
await check("registrarEscrow guarda escrow, tasa, aprueba e inserta historial", async () => {
  const r = await registrarEscrow(client, { campanaId: id, contractId: "CABC", txHash: "hash1", tasa: 4000, rsUsuarioId: rs.id });
  eq(r.yaAprobada, false);
  const c = await estado(id);
  eq(c.estado, "aprobada"); eq(c.escrow_id, "CABC"); eq(c.escrow_tx_hash, "hash1"); eq(Number(c.tasa_cop_usdc), 4000);
  const h = (await pg.query("SELECT count(*)::int n FROM historial_estado WHERE campana_id=$1 AND estado_nuevo='aprobada'", [id])).rows[0].n;
  eq(h, 1);
});
await check("idempotente: segunda llamada no duplica", async () => {
  const r = await registrarEscrow(client, { campanaId: id, contractId: "CABC", txHash: null, tasa: 0, rsUsuarioId: rs.id });
  eq(r.yaAprobada, true);
  const h = (await pg.query("SELECT count(*)::int n FROM historial_estado WHERE campana_id=$1 AND estado_nuevo='aprobada'", [id])).rows[0].n;
  eq(h, 1);
});
await rechaza("cargarCampanaEscrow ya con escrow no exige estado", async () => { await cargarCampanaEscrow(client, id); throw new Error("x"); }, /^x$/);
await check("publicar conserva la tasa ya fijada", async () => {
  await pg.query("UPDATE parametro SET valor='5000' WHERE clave='tasa_cop_usdc'");
  await publicarCampana(client, id, rs.id, new Date(Date.now() + 5 * 86400000));
  const c = await estado(id);
  eq(c.estado, "publicada"); eq(Number(c.tasa_cop_usdc), 4000);
});
await check("publicar sin tasa previa usa la vigente", async () => {
  const id2 = await crearBorrador(client, g.id, OK, u.id);
  await enviarARevision(client, id2, u.id);
  await cambiarEstado(client, id2, "aprobada", "rs", rs.id);
  await publicarCampana(client, id2, rs.id, new Date(Date.now() + 5 * 86400000));
  eq(Number((await estado(id2)).tasa_cop_usdc), 5000);
});
await rechaza("no registra si la campaña no está en revisión", async () => {
  const id3 = await crearBorrador(client, g.id, OK, u.id);
  await registrarEscrow(client, { campanaId: id3, contractId: "CX", txHash: null, tasa: 4000, rsUsuarioId: rs.id });
}, /no permitida/);
await check("estado intacto tras fallo (rollback)", async () => {
  const n = (await pg.query("SELECT count(*)::int n FROM campana WHERE escrow_id='CX'")).rows[0].n;
  eq(n, 0);
});
await rechaza("grupo no habilitado no aprueba", async () => {
  const id4 = await crearBorrador(client, g.id, OK, u.id);
  await enviarARevision(client, id4, u.id);
  await pg.query("UPDATE grupo SET estado_habilitacion='revocado' WHERE id=$1", [g.id]);
  try { await cargarCampanaEscrow(client, id4); } finally { await pg.query("UPDATE grupo SET estado_habilitacion='habilitado' WHERE id=$1", [g.id]); }
}, /habilitado/);

const fallos = res.filter((r) => !r[0]);
for (const [ok, n] of res) console.log(ok ? "OK  " : "FAIL", n);
console.log(`${res.length - fallos.length}/${res.length} pruebas pasaron`);
process.exit(fallos.length ? 1 : 0);
