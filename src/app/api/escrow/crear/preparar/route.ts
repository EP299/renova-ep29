import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { conConexion } from "@/lib/dominio/campanas-db";
import { ErrorEscrow, armarDeployEscrow, cargarCampanaEscrow } from "@/lib/dominio/escrow";
import { deployMultiReleaseEscrow } from "@/lib/trustless/client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// RS: arma el XDR sin firmar que despliega el escrow multi-release de la campaña.
export async function POST(req: Request) {
  await connection();
  const u = await requireRole("rs");
  const body = await req.json().catch(() => ({}));
  const campanaId = body?.campanaId;
  if (typeof campanaId !== "string" || !UUID.test(campanaId))
    return Response.json({ error: "Solicitud inválida." }, { status: 400 });
  if (!process.env.TRUSTLESS_API_KEY?.trim())
    return Response.json({ error: "Trustless Work no está configurado." }, { status: 503 });
  try {
    const c = await conConexion((e) => cargarCampanaEscrow(e, campanaId));
    if (c.escrowId) return Response.json({ yaCreado: true });
    const tx = await deployMultiReleaseEscrow(armarDeployEscrow(c, u.wallet));
    return Response.json({ xdr: tx.xdr });
  } catch (e) {
    if (e instanceof ErrorEscrow) return Response.json({ error: e.message }, { status: 409 });
    console.error(e);
    return Response.json(
      { error: `No se pudo preparar el escrow en Trustless Work. ${e instanceof Error ? e.message : ""}`.trim() },
      { status: 502 },
    );
  }
}
