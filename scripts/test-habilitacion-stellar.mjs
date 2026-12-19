// Prueba en vivo (testnet) de validarXdrFirmado con XDR reales firmados + flujo completo.
// habilitacion-stellar.ts importa "@/lib/stellar/sello" (alias); se registra un hook de resolución
// solo en este script para que node lo resuelva, sin tocar src.
import { register } from "node:module";
import { Keypair, TransactionBuilder, Account, Asset, Operation, BASE_FEE, Networks } from "@stellar/stellar-sdk";

const srcRoot = new URL("../src/", import.meta.url).href;
const hooks =
  "export async function resolve(s,c,n){if(s.startsWith('@/')){" +
  `return n(${JSON.stringify(srcRoot)}+s.slice(2)+'.ts',c);}return n(s,c);}`;
register("data:text/javascript," + encodeURIComponent(hooks), import.meta.url);

const S = await import("../src/lib/stellar/sello.ts");
const { validarXdrFirmado } = await import("../src/lib/dominio/habilitacion-stellar.ts");

let fallos = 0;
const paso = (n, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${n}${extra ? " - " + extra : ""}`);
  if (!ok) fallos++;
};
const firmar = (xdr, kp) => {
  const tx = TransactionBuilder.fromXDR(xdr, S.NETWORK_PASSPHRASE);
  tx.sign(kp);
  return tx.toXDR();
};
const fondear = async (a) => {
  const r = await fetch(`https://friendbot.stellar.org?addr=${a}`);
  if (!r.ok) throw new Error(`Friendbot HTTP ${r.status}`);
};
const acepta = (n, fn) => {
  try {
    fn();
    paso(n, true);
  } catch (e) {
    paso(n, false, "rechazó: " + e.message);
  }
};
const rechaza = (n, fn) => {
  try {
    fn();
    paso(n, false, "fue ACEPTADO (debía rechazar)");
  } catch (e) {
    paso(n, true, e.message);
  }
};
// Construye y firma una tx arbitraria (sin red; secuencia ficticia).
const armar = (srcPub, ops, kp) => {
  const b = new TransactionBuilder(new Account(srcPub, "100"), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET });
  ops.forEach((o) => b.addOperation(o));
  const tx = b.setTimeout(180).build();
  if (kp) tx.sign(kp);
  return tx.toXDR();
};

const emisor = Keypair.random();
const grupo = Keypair.random();
const otro = Keypair.random();
const iss = emisor.publicKey();
const grp = grupo.publicKey();
const oth = otro.publicKey();
process.env.RENOVA_ISSUER = iss;

try {
  await Promise.all([fondear(iss), fondear(grp), fondear(oth)]);
  paso("fondear cuentas", true);
} catch (e) {
  console.log(`FAIL fondear - ${e.message}`);
  process.exit(1);
}

const R = (code, issuer) => new Asset(code, issuer);
const A = R("RENOVA", iss);
const optI = { fuente: iss, issuer: iss, grupoWallet: grp };
const optG = { fuente: grp, issuer: iss };

// ---- XDR reales construidos con los builders ----
const xCfg = firmar(await S.buildConfigurarEmisor(iss), emisor);
const xTrust = firmar(await S.buildTrustlineGrupo(grp, iss), grupo);

console.log("\n== Aceptados ==");
acepta("configurar válido", () => validarXdrFirmado(xCfg, "configurar", optI));
acepta("trustline válida", () => validarXdrFirmado(xTrust, "trustline", optG));

console.log("\n== Flujo real en testnet (envío) ==");
let xEmi, xRev;
try {
  await S.enviarTransaccion(xCfg);
  paso("enviar configurar", true);
  await S.enviarTransaccion(xTrust);
  paso("enviar trustline", true);
  xEmi = firmar(await S.buildEmitirSello(iss, grp), emisor);
  acepta("emisión válida", () => validarXdrFirmado(xEmi, "emision", optI));
  await S.enviarTransaccion(xEmi);
  const v = await S.verificarSello(grp, iss);
  paso("verificar vigente tras emisión", v.vigente === true, `balance ${v.balance}`);
  xRev = firmar(await S.buildRevocarSello(iss, grp), emisor);
  acepta("revocación válida (con clawback)", () => validarXdrFirmado(xRev, "revocacion", optI));
  await S.enviarTransaccion(xRev);
  const d = await S.verificarSello(grp, iss);
  paso("verificar NO vigente tras revocar", d.vigente === false, `balance ${d.balance}, autorizado ${d.autorizado}`);
} catch (e) {
  paso("flujo real", false, e.message);
}

console.log("\n== Rechazos: trustline ==");
rechaza("trustline: fuente distinta", () => validarXdrFirmado(xTrust, "trustline", { ...optG, fuente: oth }));
rechaza("trustline: firmada por llave equivocada (no valida la firma)", () =>
  validarXdrFirmado(firmar(xTrust.length ? armar(grp, [Operation.changeTrust({ asset: A })]) : "", otro), "trustline", optG));
rechaza("trustline: sin firma", () => validarXdrFirmado(armar(grp, [Operation.changeTrust({ asset: A })]), "trustline", optG));
rechaza("trustline: otro emisor", () =>
  validarXdrFirmado(armar(grp, [Operation.changeTrust({ asset: R("RENOVA", oth) })], grupo), "trustline", optG));
rechaza("trustline: otro código", () =>
  validarXdrFirmado(armar(grp, [Operation.changeTrust({ asset: R("OTRO", iss) })], grupo), "trustline", optG));
rechaza("trustline: op extra", () =>
  validarXdrFirmado(armar(grp, [Operation.changeTrust({ asset: A }), Operation.changeTrust({ asset: A })], grupo), "trustline", optG));
rechaza("trustline: op source ajena", () =>
  validarXdrFirmado(armar(grp, [Operation.changeTrust({ asset: A, source: oth })], grupo), "trustline", optG));
rechaza("trustline: tipo emisión", () => validarXdrFirmado(xTrust, "emision", { ...optG, grupoWallet: grp }));

console.log("\n== Rechazos: configurar ==");
rechaza("configurar: fuente distinta", () => validarXdrFirmado(xCfg, "configurar", { ...optI, fuente: oth }));
rechaza("configurar: op extra", () =>
  validarXdrFirmado(armar(iss, [Operation.setOptions({ setFlags: 1 }), Operation.setOptions({ setFlags: 2 })], emisor), "configurar", optI));
rechaza("configurar: sin ops de setOptions (payment)", () =>
  validarXdrFirmado(armar(iss, [Operation.payment({ destination: oth, asset: Asset.native(), amount: "1" })], emisor), "configurar", optI));
rechaza("configurar validado como trustline", () => validarXdrFirmado(xCfg, "trustline", optI));
// Observación: setOptions arbitrario (p. ej. cambiar masterWeight/signer) pasa como 'configurar'
rechaza("configurar: setOptions malicioso (setSigner/masterWeight=0)", () =>
  validarXdrFirmado(armar(iss, [Operation.setOptions({ masterWeight: 0 })], emisor), "configurar", optI));

console.log("\n== Rechazos: emisión ==");
const emiOps = (o = {}) => [
  Operation.setTrustLineFlags({ trustor: o.trustor ?? grp, asset: o.asset ?? A, flags: { authorized: true } }),
  Operation.payment({ destination: o.dest ?? grp, asset: o.asset ?? A, amount: o.amount ?? "1" }),
];
acepta("emisión armada a mano = válida (control)", () => validarXdrFirmado(armar(iss, emiOps(), emisor), "emision", optI));
rechaza("emisión: sin firma", () => validarXdrFirmado(armar(iss, emiOps()), "emision", optI));
rechaza("emisión: firmada por llave equivocada", () => validarXdrFirmado(armar(iss, emiOps(), otro), "emision", optI));
rechaza("emisión: fuente es otra cuenta", () => validarXdrFirmado(armar(oth, emiOps(), otro), "emision", optI));
rechaza("emisión: monto 2", () => validarXdrFirmado(armar(iss, emiOps({ amount: "2" }), emisor), "emision", optI));
rechaza("emisión: monto 0.5", () => validarXdrFirmado(armar(iss, emiOps({ amount: "0.5" }), emisor), "emision", optI));
rechaza("emisión: destino otro grupo", () => validarXdrFirmado(armar(iss, emiOps({ dest: oth }), emisor), "emision", optI));
rechaza("emisión: trustor otro grupo", () => validarXdrFirmado(armar(iss, emiOps({ trustor: oth }), emisor), "emision", optI));
rechaza("emisión: sin payment", () => validarXdrFirmado(armar(iss, emiOps().slice(0, 1), emisor), "emision", optI));
rechaza("emisión: op extra", () =>
  validarXdrFirmado(armar(iss, [...emiOps(), Operation.payment({ destination: oth, asset: A, amount: "1" })], emisor), "emision", optI));
rechaza("emisión: orden invertido", () => validarXdrFirmado(armar(iss, emiOps().reverse(), emisor), "emision", optI));
rechaza("emisión: asset otro emisor", () => validarXdrFirmado(armar(iss, emiOps({ asset: R("RENOVA", oth) }), emisor), "emision", optI));
rechaza("emisión: asset otro código", () => validarXdrFirmado(armar(iss, emiOps({ asset: R("FAKE", iss) }), emisor), "emision", optI));
rechaza("emisión: grupoWallet no indicado", () => validarXdrFirmado(armar(iss, emiOps(), emisor), "emision", { fuente: iss, issuer: iss }));
if (xEmi) rechaza("emisión validada como revocación", () => validarXdrFirmado(xEmi, "revocacion", optI));
if (xEmi) rechaza("emisión validada como emisión de otro grupo", () => validarXdrFirmado(xEmi, "emision", { ...optI, grupoWallet: oth }));

console.log("\n== Rechazos: revocación ==");
const flag = (o = {}) =>
  Operation.setTrustLineFlags({ trustor: o.trustor ?? grp, asset: o.asset ?? A, flags: { authorized: o.auth ?? false } });
const claw = (o = {}) => Operation.clawback({ asset: o.asset ?? A, from: o.from ?? grp, amount: "1" });
acepta("revocación armada: solo deautorizar (sin saldo)", () => validarXdrFirmado(armar(iss, [flag()], emisor), "revocacion", optI));
acepta("revocación armada: clawback + deautorizar", () => validarXdrFirmado(armar(iss, [claw(), flag()], emisor), "revocacion", optI));
rechaza("revocación: sin firma", () => validarXdrFirmado(armar(iss, [claw(), flag()]), "revocacion", optI));
rechaza("revocación: firmada por llave equivocada", () => validarXdrFirmado(armar(iss, [claw(), flag()], otro), "revocacion", optI));
rechaza("revocación: fuente otra cuenta", () => validarXdrFirmado(armar(oth, [claw(), flag()], otro), "revocacion", optI));
rechaza("revocación: autoriza en vez de desautorizar", () => validarXdrFirmado(armar(iss, [claw(), flag({ auth: true })], emisor), "revocacion", optI));
rechaza("revocación: otro grupo (trustor)", () => validarXdrFirmado(armar(iss, [claw(), flag({ trustor: oth })], emisor), "revocacion", optI));
rechaza("revocación: clawback a otro grupo", () => validarXdrFirmado(armar(iss, [claw({ from: oth }), flag()], emisor), "revocacion", optI));
rechaza("revocación: asset otro emisor", () => validarXdrFirmado(armar(iss, [claw({ asset: R("RENOVA", oth) }), flag()], emisor), "revocacion", optI));
rechaza("revocación: asset otro código", () => validarXdrFirmado(armar(iss, [flag({ asset: R("FAKE", iss) })], emisor), "revocacion", optI));
rechaza("revocación: 3 ops", () => validarXdrFirmado(armar(iss, [claw(), claw(), flag()], emisor), "revocacion", optI));
rechaza("revocación: orden invertido", () => validarXdrFirmado(armar(iss, [flag(), claw()], emisor), "revocacion", optI));
rechaza("revocación: sin ops útiles (payment)", () =>
  validarXdrFirmado(armar(iss, [Operation.payment({ destination: oth, asset: A, amount: "1" })], emisor), "revocacion", optI));
if (xRev) rechaza("revocación validada como emisión", () => validarXdrFirmado(xRev, "emision", optI));

console.log("\n== Entradas inválidas ==");
rechaza("XDR basura", () => validarXdrFirmado("x".repeat(50), "trustline", optG));
rechaza("XDR no string", () => validarXdrFirmado(123, "trustline", optG));
rechaza("XDR vacío", () => validarXdrFirmado("", "trustline", optG));

console.log(fallos ? `\n${fallos} verificación(es) fallaron` : "\nTodo PASS");
process.exit(fallos ? 1 : 0);
