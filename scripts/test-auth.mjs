// Pruebas de la lógica pura de autenticación (sin BD ni red). Uso: npm run test:auth
import assert from "node:assert/strict";
import { Asset, Keypair, TransactionBuilder, Account, Operation, BASE_FEE } from "@stellar/stellar-sdk";
import { buildChallenge, verifyChallenge, newNonce, TESTNET_PASSPHRASE as P } from "../src/lib/auth/challenge.ts";
import { signToken, verifyToken } from "../src/lib/auth/jwt.ts";

let ok = 0;
async function t(name, fn) {
  try { await fn(); ok++; console.log("ok  -", name); }
  catch (e) { console.error("FAIL -", name, "\n", e.message); process.exitCode = 1; }
}
const sign = (xdr, kp) => { const tx = TransactionBuilder.fromXDR(xdr, P); tx.sign(kp); return tx.toXDR(); };

const user = Keypair.random();
const wallet = user.publicKey();

await t("desafío válido firmado pasa", () => {
  const { xdr, nonce } = buildChallenge(wallet);
  assert.equal(verifyChallenge(sign(xdr, user), wallet, nonce), true);
});
await t("sin firma falla", () => {
  const { xdr, nonce } = buildChallenge(wallet);
  assert.equal(verifyChallenge(xdr, wallet, nonce), false);
});
await t("firma de otra wallet falla", () => {
  const { xdr, nonce } = buildChallenge(wallet);
  assert.equal(verifyChallenge(sign(xdr, Keypair.random()), wallet, nonce), false);
});
await t("cuenta origen distinta falla", () => {
  const other = Keypair.random();
  const { xdr, nonce } = buildChallenge(other.publicKey());
  assert.equal(verifyChallenge(sign(xdr, other), wallet, nonce), false);
});
await t("nonce alterado / repetido de otro desafío falla", () => {
  const { xdr } = buildChallenge(wallet);
  assert.equal(verifyChallenge(sign(xdr, user), wallet, newNonce()), false);
});
await t("desafío vencido falla", () => {
  const { xdr, nonce } = buildChallenge(wallet, undefined, P, Math.floor(Date.now() / 1000) - 3600);
  assert.equal(verifyChallenge(sign(xdr, user), wallet, nonce), false);
});
await t("operación distinta falla", () => {
  const nonce = newNonce();
  const tx = new TransactionBuilder(new Account(wallet, "-1"), { fee: BASE_FEE, networkPassphrase: P })
    .addOperation(Operation.manageData({ name: "otra cosa", value: nonce }))
    .setTimeout(300).build();
  tx.sign(user);
  assert.equal(verifyChallenge(tx.toXDR(), wallet, nonce), false);
});
await t("operación extra falla", () => {
  const nonce = newNonce();
  const tx = new TransactionBuilder(new Account(wallet, "-1"), { fee: BASE_FEE, networkPassphrase: P })
    .addOperation(Operation.manageData({ name: "renova auth", value: nonce }))
    .addOperation(Operation.payment({ destination: Keypair.random().publicKey(), asset: Asset.native(), amount: "1" }))
    .setTimeout(300).build();
  tx.sign(user);
  assert.equal(verifyChallenge(tx.toXDR(), wallet, nonce), false);
});
await t("XDR basura no lanza y falla", () => {
  assert.equal(verifyChallenge("AAAA", wallet, "x"), false);
});
await t("passphrase de otra red falla", () => {
  const { xdr, nonce } = buildChallenge(wallet);
  assert.equal(verifyChallenge(sign(xdr, user), wallet, nonce, "Public Global Stellar Network ; September 2015"), false);
});

const secret = "x".repeat(40);
await t("JWT válido se verifica", async () => {
  const tk = await signToken({ sub: "1", rol: "grupo" }, secret, "session", "7d");
  assert.equal((await verifyToken(tk, secret, "session")).rol, "grupo");
});
await t("JWT alterado falla", async () => {
  const tk = await signToken({ sub: "1" }, secret, "session", "7d");
  const [h, p, s] = tk.split(".");
  const forged = Buffer.from(JSON.stringify({ sub: "2", aud: "session", exp: 9999999999 })).toString("base64url");
  assert.equal(await verifyToken(`${h}.${forged}.${s}`, secret, "session"), null);
  assert.equal(await verifyToken(`${h}.${p}.${s.slice(0, -2)}AA`, secret, "session"), null);
});
await t("JWT vencido falla", async () => {
  const tk = await signToken({ sub: "1" }, secret, "session", "-10s");
  assert.equal(await verifyToken(tk, secret, "session"), null);
});
await t("JWT con otra audiencia o secreto falla", async () => {
  const tk = await signToken({ sub: "1" }, secret, "nonce", "5m");
  assert.equal(await verifyToken(tk, secret, "session"), null);
  assert.equal(await verifyToken(tk, "y".repeat(40), "nonce"), null);
});
await t("secreto corto o ausente lanza", async () => {
  await assert.rejects(() => signToken({}, "corto", "session", "1h"));
  await assert.rejects(() => signToken({}, undefined, "session", "1h"));
});

console.log(`\n${ok} pruebas ok`);
