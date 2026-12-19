import { connection } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { buildChallenge, TESTNET_PASSPHRASE } from "@/lib/auth/challenge";
import { guardarNonce } from "@/lib/auth/session";

export async function GET(request: Request) {
  await connection();
  const wallet = new URL(request.url).searchParams.get("wallet") ?? "";
  if (!StrKey.isValidEd25519PublicKey(wallet)) {
    return Response.json({ error: "Wallet no válida." }, { status: 400 });
  }
  const { xdr, nonce } = buildChallenge(wallet);
  await guardarNonce(wallet, nonce);
  return Response.json({ xdr, networkPassphrase: TESTNET_PASSPHRASE });
}
