// Revisión de privacidad on-chain (issue #24; RNF-01, RNF-04): lo que se escribe en Stellar/Trustless Work no
// lleva datos personales, ni hay secretos en el repositorio. Se ejecuta en CI y antes de la entrega.
import { PGlite } from "@electric-sql/pglite";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "./lib/db.mjs";
import { armarDeployEscrow } from "../src/lib/dominio/escrow.ts";
import { evidenciaParaEscrow } from "../src/lib/dominio/liberacion.ts";

const resultados = [];
async function check(nombre, fn) {
  try { await fn(); resultados.push([true, nombre]); } catch (e) { resultados.push([false, `${nombre} -> ${e.message}`]); }
}
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."); // decodifica espacios (%20) en la ruta

// --- 1. Payload de creación del escrow ---------------------------------------------------------------
const PII = ["María Pérez", "CC 1.234.567", "niño Juan", "3001234567", "maria@correo.com", "Calle 45 #12-30"];
const campana = {
  id: "11111111-2222-3333-4444-555555555555",
  titulo: `Ayuda para ${PII[1]} y el ${PII[2]}`,
  descripcion: `Contacto ${PII[0]} ${PII[3]} ${PII[4]} ${PII[5]}`,
  estado: "en_revision", presupuesto: 1000000, escrowId: null, tasa: 4000, grupoWallet: "GGRUPO",
  hitos: [{ descripcion: `Entregar a ${PII[0]}`, monto: 600000 }, { descripcion: `Foto de ${PII[2]}`, monto: 400000 }],
};
await check("escrow: el payload on-chain no incluye texto libre del grupo", () => {
  const json = JSON.stringify(armarDeployEscrow(campana, "GRS"));
  for (const p of PII) if (json.includes(p)) throw new Error(`filtra "${p}"`);
  for (const p of [campana.titulo, campana.descripcion]) if (json.includes(p)) throw new Error("filtra título o descripción");
});
await check("escrow: solo wallets, montos, ids y etiquetas neutras", () => {
  const p = armarDeployEscrow(campana, "GRS");
  if (!/^Renova · campaña [0-9a-f]{8}$/.test(p.title)) throw new Error(`título: ${p.title}`);
  if (p.description !== `Campaña Renova ${campana.id}`) throw new Error(`descripción: ${p.description}`);
  if (p.engagementId !== campana.id) throw new Error("engagementId debe ser el uuid");
  p.milestones.forEach((m, i) => { if (m.description !== `Hito ${i + 1}`) throw new Error(`hito: ${m.description}`); });
});

// --- 2. Evidencia hacia el escrow ------------------------------------------------------------------------
const pg = new PGlite();
const client = {
  async query(sql, params) {
    if (params && params.length) return pg.query(sql, params);
    const res = await pg.exec(sql);
    return res[res.length - 1] ?? { rows: [] };
  },
};
await migrate(client);
const one = async (sql, p) => (await pg.query(sql, p)).rows[0];
const u = await one("INSERT INTO usuario (wallet, rol, nombre) VALUES ('GG','grupo','G') RETURNING id");
const g = await one("INSERT INTO grupo (usuario_id, nombre_organizacion, estado_habilitacion) VALUES ($1,'Org','habilitado') RETURNING id", [u.id]);
const c = await one("INSERT INTO campana (grupo_id, titulo, meta, presupuesto, estado) VALUES ($1,'C',1,1000,'en_ejecucion') RETURNING id", [g.id]);
const h = await one("INSERT INTO hito (campana_id, orden, descripcion, monto, estado) VALUES ($1,1,'h',500,'evidencia_enviada') RETURNING id", [c.id]);
await pg.query("INSERT INTO evidencia (hito_id, archivo_key, sha256, descripcion, cumple_privacidad) VALUES ($1,'evidencias/secreta.jpg','abc123',$2,true)", [h.id, `Foto de ${PII[2]} con ${PII[0]}`]);
await check("evidencia: lo que va a la cadena es solo el hash SHA-256", async () => {
  const t = await evidenciaParaEscrow(client, h.id);
  if (t !== "sha256:abc123") throw new Error(`obtenido: ${t}`);
});
await pg.close();

// --- 3. Código fuente: nada de memos y solo operaciones esperadas ----------------------------------------
function* archivos(dir) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) yield* archivos(p);
    else if (/\.(ts|tsx)$/.test(f)) yield p;
  }
}
const fuentes = [...archivos(path.join(raiz, "src"))].map((p) => [p, readFileSync(p, "utf8")]);
await check("código: ninguna transacción Stellar escribe memos", () => {
  const malos = fuentes.filter(([, s]) => /\.addMemo\(|\bMemo\.(text|id|hash|return)\(|\bmemo\s*:/.test(s)).map(([p]) => path.relative(raiz, p));
  if (malos.length) throw new Error(`memos en ${malos.join(", ")}`);
});
const PERMITIDAS = new Set(["setOptions", "changeTrust", "setTrustLineFlags", "payment", "clawback", "manageData"]);
await check("código: solo operaciones Stellar esperadas (sello, trustline, desafío de login y ancla)", () => {
  const usadas = new Set();
  for (const [, s] of fuentes) for (const m of s.matchAll(/\bOperation\.([a-zA-Z]+)\(/g)) usadas.add(m[1]);
  const extra = [...usadas].filter((o) => !PERMITIDAS.has(o));
  if (extra.length) throw new Error(`operaciones no revisadas: ${extra.join(", ")}`);
});
await check("código: manageData solo en el desafío de login (nunca se envía) y en el ancla de donaciones en especie", () => {
  const con = fuentes.filter(([, s]) => /Operation\.manageData\(/.test(s)).map(([p]) => path.relative(raiz, p).replace(/\\/g, "/")).sort();
  const esperado = ["src/lib/auth/challenge.ts", "src/lib/stellar/ancla.ts"];
  if (JSON.stringify(con) !== JSON.stringify(esperado)) throw new Error(`manageData en ${con.join(", ")}`);
  const ch = fuentes.find(([p]) => p.endsWith(path.join("auth", "challenge.ts")))[1];
  if (/submitTransaction|sendTransaction/.test(ch)) throw new Error("el desafío se envía a la red");
});
await check("ancla: el nombre solo puede ser la etiqueta con patrón fijo y el valor un hash de 32 bytes", () => {
  const an = fuentes.find(([p]) => p.endsWith(path.join("stellar", "ancla.ts")))[1];
  if (!/RE_ETIQUETA = \/\^renova:esp:\(\[0-9a-f\]\{8\}\):\(val\|ent\):\(\\d\{8\}T\\d\{6\}Z\):\(\\d\{5\}\)\$\//.test(an)) throw new Error("cambió el patrón de la etiqueta; revisar RNF-01");
  if (!/op\.value\.length !== 32/.test(an)) throw new Error("el valor ya no se limita a 32 bytes");
  if (/addMemo|Memo\./.test(an.replace(/\/\/.*$/gm, "")) ) throw new Error("el ancla usa memo");
  if (/submitTransaction/.test(an)) throw new Error("el ancla debe enviarse por el módulo de envío común");
});
await check("ancla: el resumen que se hashea no incluye donador, detalle del lugar, notas ni archivos", () => {
  const es = fuentes.find(([p]) => p.endsWith(path.join("dominio", "especie.ts")))[1];
  const ini = es.indexOf("export async function registroParaAncla");
  const cuerpo = es.slice(ini, es.indexOf("export type AnclaEspecie"));
  for (const prohibido of ["detalle_privado", "donador_id", "nombre_o_razon_social", "evidencia_key", "nota"]) {
    if (cuerpo.includes(prohibido)) throw new Error(`el resumen del ancla usa ${prohibido}`);
  }
});

// --- 4. Secretos en el repositorio -----------------------------------------------------------------------
const tracked = execFileSync("git", ["ls-files"], { cwd: raiz, encoding: "utf8" }).split("\n").filter(Boolean);
await check("secretos: no hay archivos .env versionados (solo .env.example)", () => {
  const envs = tracked.filter((f) => /(^|\/)\.env/.test(f) && f !== ".env.example");
  if (envs.length) throw new Error(envs.join(", "));
});
await check("secretos: .env.example no trae valores en variables sensibles", () => {
  const malas = readFileSync(path.join(raiz, ".env.example"), "utf8").split("\n")
    .filter((l) => !l.trimStart().startsWith("#") && /(KEY|SECRET|SEED_)/.test(l.split("=")[0]) && !/^SEED_DEMO(_SIMULADO)?=/.test(l) && l.split("=")[1]?.trim());
  if (malas.length) throw new Error(malas.map((l) => l.split("=")[0]).join(", "));
});
await check("secretos: ninguna semilla secreta Stellar (S...) ni llave de API en archivos versionados", () => {
  const hallazgos = [];
  for (const f of tracked) {
    if (f === "package-lock.json" || /\.(png|jpg|jpeg|ico|pdf|woff2?)$/.test(f)) continue;
    let s;
    try { s = readFileSync(path.join(raiz, f), "utf8"); } catch { continue; }
    if (/\bS[A-Z2-7]{55}\b/.test(s)) hallazgos.push(`${f}: posible semilla secreta Stellar`);
    if (/(api[_-]?key|secret|password|token)\s*[:=]\s*["'][A-Za-z0-9_\-]{20,}["']/i.test(s)) hallazgos.push(`${f}: posible credencial literal`);
  }
  if (hallazgos.length) throw new Error(hallazgos.join("; "));
});

const fallos = resultados.filter(([ok]) => !ok);
for (const [ok, n] of resultados) console.log(`${ok ? "OK  " : "FAIL"} ${n}`);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas pasan`);
process.exit(fallos.length ? 1 : 0);
