// Prueba EN VIVO (Stellar testnet) del ancla de donaciones en especie, con una llave desechable.
// Verifica que la red acepta el manageData (etiqueta + hash de 32 bytes) y que el dato se puede leer de vuelta.
import { Keypair, TransactionBuilder, Horizon } from "@stellar/stellar-sdk";
import { createHash } from "node:crypto";
import { etiquetaAncla, buildAncla, validarXdrAncla } from "../src/lib/stellar/ancla.ts";
import { enviarTransaccion, NETWORK_PASSPHRASE } from "../src/lib/stellar/sello.ts";

let fallos = 0;
const paso = (n, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${extra ? " - " + extra : ""}`); if (!ok) fallos++; };

const rs = Keypair.random();
try {
  const r = await fetch(`https://friendbot.stellar.org?addr=${rs.publicKey()}`);
  if (!r.ok) throw new Error(`Friendbot HTTP ${r.status}`);
  paso("fondear la wallet de RS (desechable) con Friendbot", true);
} catch (e) {
  console.log(`FAIL fondear con Friendbot - ${e.message}. Friendbot/Horizon inalcanzable; no se puede probar.`);
  process.exit(1);
}

const id = crypto.randomUUID();
const hash = createHash("sha256").update(`registro de prueba ${id}`).digest("hex");
const nombre = etiquetaAncla({ donacionId: id, paso: "validacion", municipioCodigo: "08001" });
try {
  const xdr = await buildAncla(rs.publicKey(), nombre, hash);
  paso("armar el XDR sin firmar con la secuencia real de la cuenta", true, nombre);
  const t = TransactionBuilder.fromXDR(xdr, NETWORK_PASSPHRASE);
  t.sign(rs);
  const firmado = t.toXDR();
  const v = validarXdrAncla(firmado, rs.publicKey());
  paso("el validador del servidor acepta el XDR firmado", v.nombre === nombre && v.hashHex === hash);
  const env = await enviarTransaccion(firmado);
  paso("la red acepta y registra la transacción", /^[0-9a-f]{64}$/.test(env.hash), env.hash);
  const cuenta = await new Horizon.Server("https://horizon-testnet.stellar.org").accounts().accountId(rs.publicKey()).call();
  const guardado = cuenta.data_attr?.[nombre];
  const leido = guardado ? Buffer.from(guardado, "base64").toString("hex") : null;
  paso("el hash se lee de vuelta de la cuenta (data entry) y coincide", leido === hash, leido ?? "no está");
  console.log(`\nVerifícalo en el explorador: https://stellar.expert/explorer/testnet/tx/${env.hash}`);
} catch (e) {
  paso("flujo del ancla en testnet", false, e instanceof Error ? e.message : String(e));
}
console.log(fallos ? `\n${fallos} fallo(s)` : "\nTodo bien");
process.exit(fallos ? 1 : 0);
