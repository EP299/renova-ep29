// Prueba en vivo (testnet) del flujo del Sello Renova con llaves desechables.
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import * as S from "../src/lib/stellar/sello.ts";

let fallos = 0;
const paso = (nombre, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${nombre}${extra ? " - " + extra : ""}`);
  if (!ok) fallos++;
};
const firmar = (xdr, kp) => {
  const tx = TransactionBuilder.fromXDR(xdr, S.NETWORK_PASSPHRASE);
  tx.sign(kp);
  return tx.toXDR();
};
async function fondear(addr) {
  const r = await fetch(`https://friendbot.stellar.org?addr=${addr}`);
  if (!r.ok) throw new Error(`Friendbot HTTP ${r.status}`);
}
async function correr(nombre, fn) {
  try {
    const r = await fn();
    paso(nombre, true, typeof r === "string" ? r : "");
    return r;
  } catch (e) {
    paso(nombre, false, e instanceof Error ? e.message : String(e));
    return undefined;
  }
}

const emisor = Keypair.random();
const grupo = Keypair.random();
const iss = emisor.publicKey();
const grp = grupo.publicKey();

try {
  await Promise.all([fondear(iss), fondear(grp)]);
  paso("fondear cuentas con Friendbot", true);
} catch (e) {
  console.log(`FAIL fondear cuentas con Friendbot - ${e.message}. Friendbot/Horizon inalcanzable; no se puede probar.`);
  process.exit(1);
}

await correr("configurar emisor (flags)", async () => {
  const xdr = await S.buildConfigurarEmisor(iss);
  if (!xdr) throw new Error("devolvió null");
  const r = await S.enviarTransaccion(firmar(xdr, emisor));
  return `ledger ${r.ledger}`;
});
await correr("configurar emisor es idempotente", async () => {
  const xdr = await S.buildConfigurarEmisor(iss);
  if (xdr !== null) throw new Error("debía devolver null");
});
await correr("emitir sin trustline falla limpio", async () => {
  try {
    await S.buildEmitirSello(iss, grp);
  } catch (e) {
    return e.message;
  }
  throw new Error("no falló");
});
await correr("trustline del grupo", async () => {
  const r = await S.enviarTransaccion(firmar(await S.buildTrustlineGrupo(grp, iss), grupo));
  return `ledger ${r.ledger}`;
});
const antes = await S.verificarSello(grp, iss);
paso("verificar antes de emitir = NO vigente", antes.vigente === false && antes.autorizado === false);
await correr("emitir sello", async () => {
  const r = await S.enviarTransaccion(firmar(await S.buildEmitirSello(iss, grp), emisor));
  return `ledger ${r.ledger}`;
});
const v = await S.verificarSello(grp, iss);
paso("verificar tras emitir = vigente", v.vigente === true && Number(v.balance) === 1 && v.autorizado, `balance ${v.balance}`);
await correr("revocar sello", async () => {
  const r = await S.enviarTransaccion(firmar(await S.buildRevocarSello(iss, grp), emisor));
  return `ledger ${r.ledger}`;
});
const d = await S.verificarSello(grp, iss);
paso("verificar tras revocar = NO vigente", d.vigente === false, `balance ${d.balance}, autorizado ${d.autorizado}`);
const n = await S.verificarSello(Keypair.random().publicKey(), iss);
paso("cuenta inexistente (404) = NO vigente sin lanzar", n.vigente === false);
await correr("XDR inválido da error limpio", async () => {
  try {
    await S.enviarTransaccion("basura");
  } catch (e) {
    return e.message;
  }
  throw new Error("no falló");
});

console.log(fallos ? `\n${fallos} paso(s) fallaron` : "\nTodo PASS");
process.exit(fallos ? 1 : 0);
