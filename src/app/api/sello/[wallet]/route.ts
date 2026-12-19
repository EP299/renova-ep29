import { connection } from "next/server";
import { esWalletValida, verificarSello } from "@/lib/stellar/sello";

// Verificación pública del Sello Renova: solo datos públicos de la cadena.
export async function GET(_req: Request, ctx: { params: Promise<{ wallet: string }> }) {
  await connection();
  const { wallet } = await ctx.params;
  if (!esWalletValida(wallet)) {
    return Response.json({ error: "Wallet inválida: debe empezar con G y tener 56 caracteres." }, { status: 400 });
  }
  try {
    return Response.json(await verificarSello(wallet));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Error al verificar el sello." }, { status: 502 });
  }
}
