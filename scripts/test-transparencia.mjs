import { PGlite } from "@electric-sql/pglite";
import { migrate, seed } from "./lib/db.mjs";
import { transparenciaCampana } from "../src/lib/dominio/transparencia.ts";
import {
  aportesSinCertificado, emitirCertificado, certificadosDelDonador, certificadoDelDonador, aportesDelDonadorSinCertificado, ErrorCertificado,
} from "../src/lib/dominio/certificados.ts";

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
const rechaza = async (fn, clase, m) => {
  try { await fn(); } catch (e) { if (e instanceof clase) return; throw new Error(`${m}: error inesperado ${e.message}`); }
  throw new Error(`${m}: debía fallar`);
};

await migrate(client);
await seed(client, { demo: true, env: ENV, warn: () => {} });
const rs = (await db.query("SELECT id FROM usuario WHERE rol = 'admin'")).rows[0].id;
const grupoId = (await db.query("SELECT id FROM grupo LIMIT 1")).rows[0].id;
const donante = async (wallet, nombre) => {
  const u = (await db.query("INSERT INTO usuario (rol, wallet, nombre) VALUES ('donador', $1, $2) RETURNING id", [wallet, nombre])).rows[0].id;
  const d = (await db.query("INSERT INTO donador (usuario_id, nombre_o_razon_social, estado_verificacion) VALUES ($1, $2, 'verificado') RETURNING id", [u, nombre])).rows[0].id;
  return { u, d };
};
const A = await donante("GDONANTEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "Donante A");
const B = await donante("GDONANTEBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB", "Donante B");

const campana = async (estado, tasa, titulo) => (await db.query(
  `INSERT INTO campana (grupo_id, titulo, descripcion, meta, presupuesto, estado, escrow_id, escrow_tx_hash, tasa_cop_usdc)
   VALUES ($1, $2, 'd', 1000000, 1000000, $3, 'CESCROW123', 'TXESCROW', $4) RETURNING id`, [grupoId, titulo, estado, tasa],
)).rows[0].id;
const hito = async (cid, orden, monto, estado, tx) => (await db.query(
  "INSERT INTO hito (campana_id, orden, descripcion, monto, estado, release_tx_hash, liberado_en) VALUES ($1,$2,$3,$4,$5,$6, CASE WHEN $6::text IS NULL THEN NULL ELSE now() END) RETURNING id",
  [cid, orden, `Hito ${orden}`, monto, estado, tx],
)).rows[0].id;
const aporte = async (cid, donador, usdc, tx, estado = "confirmado") => (await db.query(
  "INSERT INTO aporte (campana_id, donador_id, monto_usdc, tx_hash, estado) VALUES ($1,$2,$3,$4,$5) RETURNING id", [cid, donador, usdc, tx, estado],
)).rows[0].id;

const pub = await campana("en_ejecucion", 4000, "Pública");
const h1 = await hito(pub, 1, 500000, "liberado", "TXREL1");
const h2 = await hito(pub, 2, 250000, "aprobado", null);
await hito(pub, 3, 250000, "pendiente", null);
const a1 = await aporte(pub, A.d, 100, "TXA1");
const a2 = await aporte(pub, B.d, 50, "TXB1");
await aporte(pub, A.d, 999, "TXPEND", "pendiente");
await aporte(pub, A.d, 888, "TXFALLO", "fallido");
await db.query("INSERT INTO evidencia (hito_id, archivo_key, sha256, descripcion, cumple_privacidad, estado) VALUES ($1,'secreto/ok.jpg','abc123','Tambores comprados',true,'aprobada')", [h1]);
await db.query("INSERT INTO evidencia (hito_id, archivo_key, sha256, descripcion, cumple_privacidad, estado) VALUES ($1,'secreto/no.jpg','def456','Sin aprobar',true,'enviada')", [h2]);
await db.query("INSERT INTO evidencia (hito_id, archivo_key, sha256, descripcion, cumple_privacidad, estado) VALUES ($1,'secreto/priv.jpg','ghi789','Con rostros',false,'aprobada')", [h1]);

await check("transparencia: recibido, liberado y pendiente en USDC", async () => {
  const t = await transparenciaCampana(client, pub);
  eq(t.recibido, 150, "recibido (solo confirmados)");
  eq(t.liberado, 125, "liberado = 500000/4000");
  eq(t.pendiente, 25, "pendiente");
  eq(t.moneda, "USDC", "moneda");
  eq(t.escrowId, "CESCROW123", "escrow");
});
await check("transparencia: hitos con estado, hash de liberación y evidencia solo aprobada y con privacidad", async () => {
  const t = await transparenciaCampana(client, pub);
  eq(t.hitos.length, 3, "hitos");
  eq(t.hitos[0].releaseTxHash, "TXREL1", "hash de liberación");
  eq(t.hitos[0].monto, 125, "monto del hito en USDC");
  eq(t.hitos[0].evidencias.length, 1, "evidencias hito 1");
  eq(t.hitos[0].evidencias[0].sha256, "abc123", "sha256");
  eq(t.hitos[1].evidencias.length, 0, "evidencia sin aprobar no se muestra");
  eq(t.hitos[1].releaseTxHash, null, "sin liberar");
});
await check("transparencia: aportes confirmados con hash, sin datos del donador ni archivos", async () => {
  const t = await transparenciaCampana(client, pub);
  eq(t.aportes.length, 2, "aportes");
  const json = JSON.stringify(t);
  for (const secreto of ["Donante A", "Donante B", "GDONANTE", "secreto/", "archivo_key", "TXPEND", "TXFALLO"])
    if (json.includes(secreto)) throw new Error(`filtra ${secreto}`);
});
await check("transparencia: solo campañas publicadas, en ejecución o completadas", async () => {
  for (const e of ["borrador", "en_revision", "aprobada", "rechazada", "cancelada"]) {
    const c = await campana(e, 4000, `Privada ${e}`);
    eq(await transparenciaCampana(client, c), null, `estado ${e}`);
  }
  const comp = await campana("completada", 4000, "Completada");
  eq((await transparenciaCampana(client, comp)).estado, "completada", "completada");
  eq(await transparenciaCampana(client, "00000000-0000-0000-0000-000000000000"), null, "inexistente");
});
await check("transparencia: sin tasa congelada no inventa liberado/pendiente y muestra COP", async () => {
  const c = await campana("publicada", null, "Sin tasa");
  await hito(c, 1, 300000, "liberado", "TXR");
  const t = await transparenciaCampana(client, c);
  eq(t.moneda, "COP", "moneda");
  eq(t.liberado, null, "liberado");
  eq(t.pendiente, null, "pendiente");
  eq(t.hitos[0].monto, 300000, "monto en COP");
});
await check("transparencia: pendiente nunca es negativo", async () => {
  const c = await campana("en_ejecucion", 4000, "Sobreliberada");
  await hito(c, 1, 400000, "liberado", "TXR2");
  await aporte(c, A.d, 10, "TXSOBRE");
  eq((await transparenciaCampana(client, c)).pendiente, 0, "pendiente");
});

await check("certificados: solo aportes confirmados esperan emisión", async () => {
  const p = await aportesSinCertificado(client);
  const hashes = p.map((x) => x.txHash);
  if (!hashes.includes("TXA1") || !hashes.includes("TXB1")) throw new Error("faltan confirmados");
  if (hashes.includes("TXPEND") || hashes.includes("TXFALLO")) throw new Error("incluye no confirmados");
});
await check("certificados: RS emite con el hash del aporte y queda auditoría", async () => {
  await db.query("DELETE FROM auditoria");
  await emitirCertificado(client, a1, rs);
  const f = (await db.query("SELECT tx_hash, emitido_por FROM certificado_donacion WHERE aporte_id = $1", [a1])).rows[0];
  eq(f.tx_hash, "TXA1", "tx_hash");
  eq(f.emitido_por, rs, "emitido_por");
  eq((await db.query("SELECT count(*)::int n FROM auditoria WHERE accion='emitir_certificado_donacion' AND entidad_id=$1 AND usuario_id=$2", [a1, rs])).rows[0].n, 1, "auditoría");
});
await check("certificados: no se duplica, ni se emite para aportes no confirmados o inexistentes", async () => {
  await rechaza(() => emitirCertificado(client, a1, rs), ErrorCertificado, "duplicado");
  const pend = (await db.query("SELECT id FROM aporte WHERE tx_hash = 'TXPEND'")).rows[0].id;
  await rechaza(() => emitirCertificado(client, pend, rs), ErrorCertificado, "pendiente");
  await rechaza(() => emitirCertificado(client, "00000000-0000-0000-0000-000000000000", rs), ErrorCertificado, "inexistente");
  eq((await db.query("SELECT count(*)::int n FROM certificado_donacion")).rows[0].n, 1, "solo uno emitido");
});
await check("certificados: el donador ve solo los suyos", async () => {
  const mios = await certificadosDelDonador(client, A.u);
  eq(mios.length, 1, "A ve uno");
  eq(mios[0].donador, "Donante A", "nombre");
  eq(mios[0].monto, 100, "monto");
  eq(mios[0].txHash, "TXA1", "hash");
  eq(mios[0].campana, "Pública", "campaña");
  eq((await certificadosDelDonador(client, B.u)).length, 0, "B no ve certificados ajenos (el suyo no está emitido)");
  eq(await certificadoDelDonador(client, B.u, a1), null, "B no puede abrir el certificado de A");
  eq((await certificadoDelDonador(client, A.u, a1)).aporteId, a1, "A abre el suyo");
  eq(await certificadoDelDonador(client, A.u, a2), null, "aporte ajeno");
});
await check("certificados: el donador ve sus aportes pendientes de emisión", async () => {
  const p = await aportesDelDonadorSinCertificado(client, B.u);
  eq(p.length, 1, "B tiene uno pendiente");
  eq(p[0].monto, 50, "monto");
  eq((await aportesDelDonadorSinCertificado(client, A.u)).some((x) => x.aporteId === a1), false, "A ya no lo tiene pendiente");
  await emitirCertificado(client, a2, rs);
  eq((await aportesDelDonadorSinCertificado(client, B.u)).length, 0, "B sin pendientes tras emitir");
});

const fallos = resultados.filter(([ok]) => !ok);
for (const [ok, n] of resultados) console.log(`${ok ? "OK  " : "FAIL"} ${n}`);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas pasan`);
await db.close();
process.exit(fallos.length ? 1 : 0);
