import { connection } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { buildChallenge, TESTNET_PASSPHRASE } from "@/lib/auth/challenge";
import { guardarNonce } from "@/lib/auth/session";
import { ipDe, permitirPeticion } from "@/lib/auth/seguridad";
import { db } from "@/lib/db";

export async function GET(request: Request) {
  await connection();
  // Límite por IP; si la base falla, no se bloquea el ingreso (se registra).
  const permitido = await permitirPeticion(db(), `challenge:${ipDe(request.headers)}`, 20, 60).catch((e) => {
    console.error("[limite] challenge:", e instanceof Error ? e.message : e);
    return true;
  });
  if (!permitido) return Response.json({ error: "Demasiados intentos. Espera un minuto." }, { status: 429, headers: { "Retry-After": "60" } });
  const wallet = new URL(request.url).searchParams.get("wallet") ?? "";
  if (!StrKey.isValidEd25519PublicKey(wallet)) {
    return Response.json({ error: "Wallet no válida." }, { status: 400 });
  }
  const { xdr, nonce } = buildChallenge(wallet);
  await guardarNonce(wallet, nonce);
  return Response.json({ xdr, networkPassphrase: TESTNET_PASSPHRASE });
}
