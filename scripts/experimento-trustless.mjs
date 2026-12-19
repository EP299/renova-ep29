// Experimento en vivo (testnet) contra la API dev de Trustless Work.
// Cuentas desechables con Friendbot. Nunca imprime la llave de API.
// Uso: node scripts/experimento-trustless.mjs
import { readFileSync } from "node:fs";
import { Keypair, Horizon, TransactionBuilder, Operation, Asset, Networks } from "@stellar/stellar-sdk";

const env = {};
for (const l of readFileSync(new URL("../.env", import.meta.url), "utf8").split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const URL_API = (env.TRUSTLESS_API_URL || "").replace(/\/+$/, "");
const KEY = env.TRUSTLESS_API_KEY || "";
if (!URL_API || !KEY) throw new Error("Faltan TRUSTLESS_API_URL / TRUSTLESS_API_KEY en .env");

const ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const PASS = Networks.TESTNET;
const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");
const redact = (s) => String(s).split(KEY).join("[REDACTED]");
const short = (v) => redact(JSON.stringify(v)).slice(0, 1800);

async function api(method, path, body) {
  const res = await fetch(URL_API + path, {
    method,
    headers: { "Content-Type": "application/json", "x-api-key": KEY },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const t = await res.text();
  let d;
  try { d = JSON.parse(t); } catch { d = t; }
  return { status: res.status, data: d };
}
const log = (t, v) => console.log(`\n## ${t}\n${typeof v === "string" ? v : short(v)}`);
const trimXdr = (r) => ({ status: r.status, ...(r.data?.unsignedTransaction
  ? { body: { status: r.data.status, unsignedTransaction: `<xdr len ${r.data.unsignedTransaction.length}>` } }
  : { body: r.data }) });

function sign(xdr, kp) {
  const tx = TransactionBuilder.fromXDR(xdr, PASS);
  tx.sign(kp);
  return tx.toXDR();
}
function describeTx(xdr) {
  const tx = TransactionBuilder.fromXDR(xdr, PASS);
  return { source: tx.source, fee: tx.fee, ops: tx.operations.map((o) => o.type + (o.function ? ":" + o.function : "")) };
}

const rs = Keypair.random();
const grupo = Keypair.random();
for (const kp of [rs, grupo]) {
  const r = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
  console.log("friendbot", r.status);
}
for (const kp of [rs, grupo]) {
  const acc = await horizon.loadAccount(kp.publicKey());
  const tx = new TransactionBuilder(acc, { fee: "1000", networkPassphrase: PASS })
    .addOperation(Operation.changeTrust({ asset: new Asset("USDC", ISSUER) }))
    .setTimeout(60).build();
  tx.sign(kp);
  await horizon.submitTransaction(tx);
}
console.log("trustlines USDC listas; RS", rs.publicKey(), "grupo", grupo.publicKey());

// (1) Despliegue multi-release, 3 hitos, platformFee 0
const deployBody = {
  signer: rs.publicKey(),
  engagementId: "exp-" + Date.now(),
  title: "Experimento Renova",
  description: "Prueba de integracion testnet",
  roles: {
    approver: rs.publicKey(), serviceProvider: grupo.publicKey(), platformAddress: rs.publicKey(),
    releaseSigner: rs.publicKey(), disputeResolver: rs.publicKey(),
  },
  platformFee: 0,
  milestones: [
    { description: "Hito A", amount: 10, receiver: grupo.publicKey() },
    { description: "Hito B", amount: 20, receiver: grupo.publicKey() },
    { description: "Hito C", amount: 30, receiver: grupo.publicKey() },
  ],
  trustline: { address: ISSUER, symbol: "USDC" },
};
const dep = await api("POST", "/deployer/multi-release", deployBody);
log("1a deploy (platformFee 0)", trimXdr(dep));
if (!dep.data?.unsignedTransaction) process.exit(0);
log("1b XDR deploy", describeTx(dep.data.unsignedTransaction));
const sent = await api("POST", "/helper/send-transaction", { signedXdr: sign(dep.data.unsignedTransaction, rs) });
log("1c send-transaction", sent);
const contractId = sent.data?.contractId;
log("1d contractId", contractId || "AUSENTE; claves: " + Object.keys(sent.data || {}).join(","));
if (!contractId) process.exit(0);
await new Promise((r) => setTimeout(r, 5000));
const got = await api("GET", `/helper/get-escrow-by-contract-ids?contractIds[]=${contractId}&validateOnChain=true`);
log("1e get-escrow", got);

// (2) Fondeo sin saldo USDC
const fund = await api("POST", "/escrow/multi-release/fund-escrow", { contractId, signer: rs.publicKey(), amount: 60 });
log("2a fund-escrow sin saldo", trimXdr(fund));
if (fund.data?.unsignedTransaction) {
  log("2b XDR fund", describeTx(fund.data.unsignedTransaction));
  // Solo simulamos via API: enviar sin saldo falla y no cuesta USDC.
  const sf = await api("POST", "/helper/send-transaction", { signedXdr: sign(fund.data.unsignedTransaction, rs) });
  log("2c send fund sin saldo", sf);
}

// Indices y estados: base de milestoneIndex, aprobacion/liberacion sin saldo
for (const idx of ["0", "2", "3"]) {
  const a = await api("POST", "/escrow/multi-release/approve-milestone", { contractId, milestoneIndex: idx, approver: rs.publicKey() });
  log(`3a approve idx ${idx}`, trimXdr(a));
}
const ch = await api("POST", "/escrow/multi-release/change-milestone-status", {
  contractId, milestoneIndex: "0", newEvidence: "https://ejemplo.org/e", newStatus: "Completed", serviceProvider: grupo.publicKey(),
});
log("3b change-status Completed idx 0", trimXdr(ch));
if (ch.data?.unsignedTransaction) {
  const s = await api("POST", "/helper/send-transaction", { signedXdr: sign(ch.data.unsignedTransaction, grupo) });
  log("3c send change-status", s);
}
const ap = await api("POST", "/escrow/multi-release/approve-milestone", { contractId, milestoneIndex: "0", approver: rs.publicKey() });
if (ap.data?.unsignedTransaction) {
  log("3c2 send approve idx 0", await api("POST", "/helper/send-transaction", { signedXdr: sign(ap.data.unsignedTransaction, rs) }));
}
const rel = await api("POST", "/escrow/multi-release/release-milestone-funds", { contractId, milestoneIndex: "0", releaseSigner: rs.publicKey() });
log("3d release idx 0 sin saldo", trimXdr(rel));
const got2 = await api("GET", `/helper/get-escrow-by-contract-ids?contractIds[]=${contractId}&validateOnChain=true`);
log("3e get-escrow final", got2);
