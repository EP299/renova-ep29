// Reintentos idempotentes del envío a Stellar (RNF-12), sin red: Horizon se simula.
import { Account, Asset, Keypair, Operation, TransactionBuilder, BASE_FEE } from "@stellar/stellar-sdk";
import { enviarTransaccion, NETWORK_PASSPHRASE } from "../src/lib/stellar/sello.ts";

const resultados = [];
async function check(nombre, fn) {
  try { await fn(); resultados.push([true, nombre]); } catch (e) { resultados.push([false, `${nombre} -> ${e.message}`]); }
}
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: esperado ${b}, obtenido ${a}`); };

const kp = Keypair.random();
const tx = new TransactionBuilder(new Account(kp.publicKey(), "100"), { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
  .addOperation(Operation.payment({ destination: Keypair.random().publicKey(), asset: Asset.native(), amount: "1" }))
  .setTimeout(300).build();
tx.sign(kp);
const xdr = tx.toXDR();
const hash = Buffer.from(tx.hash()).toString("hex");

const servidor = ({ submit, consulta }) => ({
  submitTransaction: submit,
  transactions: () => ({ transaction: (h) => ({ call: () => consulta(h) }) }),
});
const rechazo = (codigo) => Object.assign(new Error("rechazada"), { response: { status: 400, data: { extras: { result_codes: { transaction: codigo } } } } });

await check("envío normal devuelve hash y ledger", async () => {
  const r = await enviarTransaccion(xdr, servidor({ submit: async () => ({ hash, ledger: 7 }), consulta: async () => { throw new Error("no debe consultar"); } }));
  eq(r.hash, hash, "hash"); eq(r.ledger, 7, "ledger");
});
await check("reintento tras corte: si ya está en la red con éxito, devuelve ese resultado (no duplica)", async () => {
  let consultas = 0;
  const r = await enviarTransaccion(xdr, servidor({
    submit: async () => { throw new Error("timeout"); },
    consulta: async (h) => { consultas++; eq(h, hash, "hash consultado"); return { successful: true, ledger: 99 }; },
  }));
  eq(r.hash, hash, "hash"); eq(r.ledger, 99, "ledger"); eq(consultas, 1, "una consulta");
});
await check("reenviar una transacción ya aplicada (tx_bad_seq) cuenta como éxito", async () => {
  const r = await enviarTransaccion(xdr, servidor({ submit: async () => { throw rechazo("tx_bad_seq"); }, consulta: async () => ({ successful: true, ledger: 5 }) }));
  eq(r.ledger, 5, "ledger");
});
await check("si no está en la red, se informa el error original (secuencia desactualizada)", async () => {
  try {
    await enviarTransaccion(xdr, servidor({ submit: async () => { throw rechazo("tx_bad_seq"); }, consulta: async () => { throw Object.assign(new Error("404"), { response: { status: 404 } }); } }));
  } catch (e) { eq(/secuencia desactualizado/i.test(e.message), true, `mensaje: ${e.message}`); return; }
  throw new Error("debía fallar");
});
await check("si la transacción quedó en la red como fallida, sigue siendo error", async () => {
  try {
    await enviarTransaccion(xdr, servidor({ submit: async () => { throw rechazo("tx_failed"); }, consulta: async () => ({ successful: false }) }));
  } catch (e) { eq(/rechaz/i.test(e.message), true, `mensaje: ${e.message}`); return; }
  throw new Error("debía fallar");
});
await check("XDR inválido no toca la red", async () => {
  try { await enviarTransaccion("basura", servidor({ submit: async () => { throw new Error("no"); }, consulta: async () => { throw new Error("no"); } })); }
  catch (e) { eq(e.message, "El XDR firmado no es válido.", "mensaje"); return; }
  throw new Error("debía fallar");
});

const fallos = resultados.filter(([ok]) => !ok);
for (const [ok, n] of resultados) console.log(`${ok ? "OK  " : "FAIL"} ${n}`);
console.log(`\n${resultados.length - fallos.length}/${resultados.length} pruebas pasan`);
process.exit(fallos.length ? 1 : 0);
