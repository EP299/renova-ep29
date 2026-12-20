// Pruebas del ancla on-chain de donaciones en especie, sin red: etiqueta, XDR y validación del XDR firmado.
import { Keypair, Networks, Operation, TransactionBuilder, Account, BASE_FEE, Memo, Asset } from "@stellar/stellar-sdk";
import { etiquetaAncla, armarXdrAncla, validarXdrAncla, etiquetaReciente, fechaDeEtiqueta, marcaUtc, RE_ETIQUETA } from "../src/lib/stellar/ancla.ts";

const resultados = [];
async function check(nombre, fn) {
  try { await fn(); resultados.push([true, nombre]); } catch (e) { resultados.push([false, `${nombre} -> ${e.message}`]); }
}
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: esperado ${b}, obtenido ${a}`); };
const lanza = (fn, re, m) => {
  try { fn(); } catch (e) { if (re && !re.test(e.message)) throw new Error(`${m}: mensaje "${e.message}"`); return; }
  throw new Error(`${m}: debía fallar`);
};
const ID = "3f2a9c1e-5b7d-4e88-9a10-abcdef012345";
const HASH = "ab".repeat(32);
const RS = Keypair.random();
const OTRO = Keypair.random();
const firmar = (xdr, kp) => { const t = TransactionBuilder.fromXDR(xdr, Networks.TESTNET); t.sign(kp); return t.toXDR(); };

await check("etiqueta: formato, fecha UTC y longitud (<=64 bytes)", () => {
  const f = new Date(Date.UTC(2026, 11, 19, 14, 5, 9));
  const n = etiquetaAncla({ donacionId: ID, paso: "validacion", municipioCodigo: "08001", fecha: f });
  eq(n, "renova:esp:3f2a9c1e:val:20261219T140509Z:08001", "etiqueta");
  if (Buffer.byteLength(n) > 64) throw new Error("más de 64 bytes");
  eq(etiquetaAncla({ donacionId: ID, paso: "entrega", fecha: f }), "renova:esp:3f2a9c1e:ent:20261219T140509Z:00000", "sin municipio");
  eq(marcaUtc(f), "20261219T140509Z", "marca");
  eq(fechaDeEtiqueta(n).getTime(), f.getTime(), "fecha de la etiqueta");
});
await check("etiqueta: solo contiene el patrón, nunca texto libre", () => {
  const n = etiquetaAncla({ donacionId: ID, paso: "entrega", municipioCodigo: "08001" });
  if (!RE_ETIQUETA.test(n)) throw new Error("no cumple el patrón");
  lanza(() => armarXdrAncla(RS.publicKey(), "1", "renova:esp:3f2a9c1e:val:20261219T140509Z:Barranquilla", HASH), /inválida/, "municipio con texto");
  lanza(() => armarXdrAncla(RS.publicKey(), "1", "Juan Perez cedula 123", HASH), /inválida/, "texto libre");
});
await check("XDR: una sola operación manageData con la etiqueta y el hash de 32 bytes, sin memo", () => {
  const n = etiquetaAncla({ donacionId: ID, paso: "validacion", municipioCodigo: "08001" });
  const tx = TransactionBuilder.fromXDR(armarXdrAncla(RS.publicKey(), "100", n, HASH), Networks.TESTNET);
  eq(tx.operations.length, 1, "operaciones"); eq(tx.operations[0].type, "manageData", "tipo");
  eq(tx.operations[0].name, n, "nombre"); eq(Buffer.from(tx.operations[0].value).toString("hex"), HASH, "valor");
  eq(tx.memo.type, "none", "memo");
  lanza(() => armarXdrAncla(RS.publicKey(), "100", n, "abc"), /SHA-256/, "hash inválido");
});
const n0 = etiquetaAncla({ donacionId: ID, paso: "validacion", municipioCodigo: "08001" });
await check("validación: acepta el XDR firmado por RS y devuelve etiqueta y hash", () => {
  const v = validarXdrAncla(firmar(armarXdrAncla(RS.publicKey(), "100", n0, HASH), RS), RS.publicKey());
  eq(v.nombre, n0, "nombre"); eq(v.hashHex, HASH, "hash");
});
await check("validación: rechaza sin firma, firma ajena o fuente distinta", () => {
  const sinFirma = armarXdrAncla(RS.publicKey(), "100", n0, HASH);
  lanza(() => validarXdrAncla(sinFirma, RS.publicKey()), /no está firmada/, "sin firma");
  lanza(() => validarXdrAncla(firmar(sinFirma, OTRO), RS.publicKey()), /no corresponde/, "firma de otro");
  lanza(() => validarXdrAncla(firmar(armarXdrAncla(OTRO.publicKey(), "1", n0, HASH), OTRO), RS.publicKey()), /no pertenece/, "otra fuente");
  lanza(() => validarXdrAncla("basura", RS.publicKey()), /inválido/, "XDR basura");
  lanza(() => validarXdrAncla(undefined, RS.publicKey()), /inválido/, "sin XDR");
});
const construir = (ops, memo) => {
  const b = new TransactionBuilder(new Account(RS.publicKey(), "100"), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET });
  for (const o of ops) b.addOperation(o);
  if (memo) b.addMemo(Memo.text(memo));
  const t = b.setTimeout(60).build(); t.sign(RS); return t.toXDR();
};
await check("validación: rechaza operaciones distintas (pago, dos operaciones, memo, valor de otro tamaño, nombre libre)", () => {
  lanza(() => validarXdrAncla(construir([Operation.payment({ destination: OTRO.publicKey(), asset: Asset.native(), amount: "1" })]), RS.publicKey()), /no es un ancla/, "pago");
  const md = Operation.manageData({ name: n0, value: Buffer.from(HASH, "hex") });
  lanza(() => validarXdrAncla(construir([md, md]), RS.publicKey()), /no es un ancla/, "dos operaciones");
  lanza(() => validarXdrAncla(construir([md], "datos personales"), RS.publicKey()), /no es un ancla/, "memo");
  lanza(() => validarXdrAncla(construir([Operation.manageData({ name: n0, value: Buffer.from("abcd", "hex") })]), RS.publicKey()), /no es un ancla/, "valor corto");
  lanza(() => validarXdrAncla(construir([Operation.manageData({ name: "nombre libre del donador", value: Buffer.from(HASH, "hex") })]), RS.publicKey()), /no es un ancla/, "nombre libre");
  lanza(() => validarXdrAncla(construir([Operation.manageData({ name: n0, value: null })]), RS.publicKey()), /no es un ancla/, "borrar dato");
});
await check("vigencia: la etiqueta debe ser reciente", () => {
  const ahora = new Date();
  eq(etiquetaReciente(etiquetaAncla({ donacionId: ID, paso: "validacion", fecha: ahora }), ahora), true, "reciente");
  eq(etiquetaReciente(etiquetaAncla({ donacionId: ID, paso: "validacion", fecha: new Date(ahora.getTime() - 3 * 3600_000) }), ahora), false, "vieja");
  eq(etiquetaReciente("cualquier cosa", ahora), false, "inválida");
});

const fallos = resultados.filter(([ok]) => !ok);
for (const [ok, n] of resultados) console.log(`${ok ? "OK  " : "FAIL"} ${n}`);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas pasan`);
process.exit(fallos.length ? 1 : 0);
