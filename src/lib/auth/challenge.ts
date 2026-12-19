// Desafío firmado con wallet (sin clave en el servidor). Sin alias '@/' para poder probarlo con node.
// La transacción nunca se envía a la red: solo prueba que el usuario controla la cuenta.
import { Account, FeeBumpTransaction, Keypair, Operation, TransactionBuilder, BASE_FEE } from "@stellar/stellar-sdk";
import { randomBytes } from "node:crypto";

export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
export const CHALLENGE_OP_NAME = "renova auth";
export const CHALLENGE_TTL_SECONDS = 300;

export function newNonce(): string {
  return randomBytes(32).toString("base64url");
}

export function buildChallenge(
  wallet: string,
  nonce: string = newNonce(),
  passphrase: string = TESTNET_PASSPHRASE,
  now: number = Math.floor(Date.now() / 1000),
): { xdr: string; nonce: string } {
  // Secuencia "-1": el builder la incrementa y la transacción queda con secuencia 0.
  const source = new Account(wallet, "-1");
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: passphrase })
    .addOperation(Operation.manageData({ name: CHALLENGE_OP_NAME, value: nonce }))
    .setTimebounds(now, now + CHALLENGE_TTL_SECONDS)
    .build();
  return { xdr: tx.toXDR(), nonce };
}

/** true solo si el XDR es exactamente el desafío esperado, firmado por `wallet`. Nunca lanza. */
export function verifyChallenge(
  xdr: string,
  wallet: string,
  nonce: string,
  passphrase: string = TESTNET_PASSPHRASE,
  now: number = Math.floor(Date.now() / 1000),
): boolean {
  try {
    if (typeof xdr !== "string" || xdr.length > 4096 || !nonce) return false;
    const tx = TransactionBuilder.fromXDR(xdr, passphrase);
    if (tx instanceof FeeBumpTransaction) return false;
    if (tx.source !== wallet || tx.sequence !== "0") return false;
    if (tx.memo.type !== "none") return false;

    const tb = tx.timeBounds;
    if (!tb) return false;
    const min = Number(tb.minTime);
    const max = Number(tb.maxTime);
    if (!(max > 0) || max - min > CHALLENGE_TTL_SECONDS || now < min || now > max) return false;

    if (tx.operations.length !== 1) return false;
    const op = tx.operations[0];
    if (op.type !== "manageData" || op.name !== CHALLENGE_OP_NAME) return false;
    if (op.source !== undefined && op.source !== wallet) return false;
    const value = op.value ? Buffer.from(op.value).toString("utf8") : "";
    if (value !== nonce) return false;

    const kp = Keypair.fromPublicKey(wallet);
    const hash = tx.hash();
    return tx.signatures.some(
      (s) =>
        Buffer.compare(Buffer.from(s.hint.value), Buffer.from(kp.signatureHint())) === 0 &&
        kp.verify(hash, Buffer.from(s.signature.value)),
    );
  } catch {
    return false;
  }
}
