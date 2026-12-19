// Pruebas puras del validador de XDR de escrow (sin red). Fixtures armados con stellar-sdk.
import { Keypair, TransactionBuilder, Account, Operation, Networks, Address, nativeToScVal, Contract, xdr } from "@stellar/stellar-sdk";
import { validarXdrEscrow, montoAStroops, stroopsAMonto, ErrorXdr } from "../src/lib/stellar/xdr-escrow.ts";

const kp = Keypair.random();
const otro = Keypair.random();
const ESCROW = Address.contract(Buffer.alloc(32, 7)).toString();
const OTRO_CONTRATO = Address.contract(Buffer.alloc(32, 9)).toString();
const W = kp.publicKey();

function construir({ fn = "fund_escrow", args, contrato = ESCROW, ops = 1, firmante = kp, fuente = W, timeout = 300, sinTiempo = false, minTime = 0, maxTime } = {}) {
  const b = new TransactionBuilder(new Account(fuente, "100"), { fee: "100000", networkPassphrase: Networks.TESTNET });
  for (let i = 0; i < ops; i++) b.addOperation(new Contract(contrato).call(fn, ...(args ?? [])));
  if (sinTiempo) b.setTimebounds(0, 0);
  else if (maxTime !== undefined) b.setTimebounds(minTime, maxTime);
  else b.setTimeout(timeout);
  const tx = b.build();
  if (firmante) tx.sign(firmante);
  return tx;
}
const fundArgs = (monto = 25_0000000n, signer = W) => [
  nativeToScVal(signer, { type: "address" }),
  nativeToScVal(monto, { type: "i128" }),
];
const mArgs = (idx = 1) => [nativeToScVal(idx, { type: "u32" }), nativeToScVal("sha256:abc | Taller", { type: "string" })];
const opts = (extra) => ({ paso: "fund", fuente: W, escrowId: ESCROW, montoStroops: 25_0000000n, ...extra });

const res = [];
function check(n, fn) { try { fn(); res.push([true, n]); } catch (e) { res.push([false, `${n} -> ${e.message}`]); } }
function rechaza(n, fn, re) {
  check(n, () => {
    try { fn(); } catch (e) {
      if (!(e instanceof ErrorXdr)) throw new Error(`no es ErrorXdr: ${e.message}`);
      if (re && !re.test(e.message)) throw new Error(`mensaje inesperado: ${e.message}`);
      return;
    }
    throw new Error("debía fallar");
  });
}
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: esperado ${b}, obtenido ${a}`); };

check("montoAStroops / stroopsAMonto exactos", () => {
  eq(montoAStroops(25), 25_0000000n, "25"); eq(montoAStroops(0.0000001), 1n, "1 stroop");
  eq(montoAStroops(1.1), 1_1000000n, "1.1"); eq(stroopsAMonto(25_0000000n), "25", "s25");
  eq(stroopsAMonto(1n), "0.0000001", "s1"); eq(stroopsAMonto(123_4500000n), "123.45", "s123.45");
});
check("fund válido", () => {
  const r = validarXdrEscrow(construir({ args: fundArgs() }).toXDR(), opts());
  eq(r.funcName, "fund_escrow", "fn"); eq(r.amountStroops, 25_0000000n, "monto"); eq(r.hash.length, 64, "hash");
});
check("fund válido con monto i64/u128 y sin Address", () => {
  const a = [nativeToScVal(25_0000000n, { type: "u128" })];
  eq(validarXdrEscrow(construir({ args: a }).toXDR(), opts()).amountStroops, 25_0000000n, "u128");
});
check("función con mayúsculas se acepta (case-insensitive)", () => {
  validarXdrEscrow(construir({ fn: "FundEscrow", args: fundArgs() }).toXDR(), opts());
});
check("completar/aprobar/liberar válidos", () => {
  const e = { fuente: W, escrowId: ESCROW, indiceHito: 1 };
  validarXdrEscrow(construir({ fn: "change_milestone_status", args: mArgs(1) }).toXDR(), { paso: "completar", ...e });
  validarXdrEscrow(construir({ fn: "approve_milestone", args: mArgs(1) }).toXDR(), { paso: "aprobar", ...e });
  validarXdrEscrow(construir({ fn: "release_milestone_funds", args: [nativeToScVal("1", { type: "string" })] }).toXDR(), { paso: "liberar", ...e });
});
check("deploy válido (sin contrato)", () => {
  const r = validarXdrEscrow(construir({ contrato: OTRO_CONTRATO, fn: "deploy" }).toXDR(), { paso: "deploy", fuente: W });
  eq(r.funcName, "deploy", "fn");
});
rechaza("rechaza fee-bump", () => {
  const inner = construir({ args: fundArgs() });
  const fb = TransactionBuilder.buildFeeBumpTransaction(otro, "200000", inner, Networks.TESTNET);
  fb.sign(otro);
  validarXdrEscrow(fb.toXDR(), opts());
}, /envolventes/);
rechaza("rechaza 2 operaciones", () => validarXdrEscrow(construir({ args: fundArgs(), ops: 2 }).toXDR(), opts()), /no son las esperadas/);
rechaza("rechaza operación que no es invokeHostFunction", () => {
  const tx = new TransactionBuilder(new Account(W, "1"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.bumpSequence({ bumpTo: "5" })).setTimeout(300).build();
  tx.sign(kp);
  validarXdrEscrow(tx.toXDR(), opts());
}, /no son las esperadas/);
rechaza("rechaza contrato distinto", () => validarXdrEscrow(construir({ contrato: OTRO_CONTRATO, args: fundArgs() }).toXDR(), opts()), /escrow de esta campaña/);
rechaza("rechaza fuente distinta", () => validarXdrEscrow(construir({ args: fundArgs() }).toXDR(), opts({ fuente: otro.publicKey() })), /no pertenece/);
rechaza("rechaza sin firma", () => validarXdrEscrow(construir({ args: fundArgs(), firmante: null }).toXDR(), opts()), /no está firmada/);
rechaza("rechaza firma de otra llave", () => validarXdrEscrow(construir({ args: fundArgs(), firmante: otro }).toXDR(), opts()), /no está firmada/);
rechaza("rechaza vigencia expirada", () => {
  const ahora = Math.floor(Date.now() / 1000);
  validarXdrEscrow(construir({ args: fundArgs(), maxTime: ahora - 60 }).toXDR(), opts());
}, /expiró/);
check("acepta sin timebounds (Trustless Work puede omitirlos)", () => { validarXdrEscrow(construir({ args: fundArgs(), sinTiempo: true }).toXDR(), opts()); });
rechaza("rechaza vigencia mayor a 24 horas", () => validarXdrEscrow(construir({ args: fundArgs(), timeout: 172800 }).toXDR(), opts()), /demasiado larga/);
rechaza("rechaza monto distinto", () => validarXdrEscrow(construir({ args: fundArgs(26_0000000n) }).toXDR(), opts()), /monto/);
rechaza("rechaza monto a otra escala (10^6)", () => validarXdrEscrow(construir({ args: fundArgs(25_000000n) }).toXDR(), opts()), /monto/);
rechaza("rechaza Address de otro aportante", () => validarXdrEscrow(construir({ args: fundArgs(25_0000000n, otro.publicKey()) }).toXDR(), opts()), /aportante/);
rechaza("rechaza función incorrecta para el paso", () => validarXdrEscrow(construir({ fn: "withdraw", args: fundArgs() }).toXDR(), opts()), /función/);
rechaza("rechaza release en paso aprobar", () => {
  validarXdrEscrow(construir({ fn: "release_milestone_funds", args: mArgs(1) }).toXDR(), { paso: "aprobar", fuente: W, escrowId: ESCROW, indiceHito: 1 });
}, /función/);
rechaza("rechaza índice de hito distinto", () => {
  validarXdrEscrow(construir({ fn: "approve_milestone", args: mArgs(2) }).toXDR(), { paso: "aprobar", fuente: W, escrowId: ESCROW, indiceHito: 1 });
}, /hito/);
rechaza("rechaza XDR basura", () => validarXdrEscrow("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", opts()), /XDR/);

let fallos = 0;
for (const [ok, n] of res) { console.log(`${ok ? "OK  " : "FAIL"} ${n}`); if (!ok) fallos++; }
console.log(`\n${res.length - fallos}/${res.length} pruebas OK`);
process.exit(fallos ? 1 : 0);
