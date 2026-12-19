import { Suspense } from "react";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { listarGruposHabilitacion } from "@/lib/dominio/habilitacion";
import { tieneTrustline } from "@/lib/dominio/habilitacion-stellar";
import { getIssuer } from "@/lib/stellar/sello";
import AprobarGrupo from "@/components/habilitacion/AprobarGrupo";
import RevocarSello from "@/components/habilitacion/RevocarSello";

function Marco({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">{children}</main>;
}

async function Contenido() {
  const u = await requireRole("rs");
  const grupos = await listarGruposHabilitacion(db());
  let issuer = "";
  let error: string | null = null;
  try {
    issuer = getIssuer();
  } catch (e) {
    error = e instanceof Error ? e.message : "Falta configurar el emisor.";
  }
  const filas = await Promise.all(
    grupos.map(async (g) => ({ g, trust: issuer && g.estado_habilitacion === "listo" ? await tieneTrustline(g.wallet, issuer) : false })),
  );
  const wallet_ok = !issuer || u.wallet === issuer;

  return (
    <Marco>
      <h1 className="text-3xl font-bold">Habilitación de grupos</h1>
      <p className="mt-2 text-slate-600">Aprueba grupos listos y emite su Sello Renova firmando con la wallet del emisor.</p>
      {error && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">{error}</p>}
      {!wallet_ok && <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-800">Tu wallet no es la del emisor; no podrás firmar emisiones.</p>}
      {filas.length === 0 && <p className="mt-6 text-slate-600">No hay grupos listos para habilitar.</p>}
      <ul className="mt-6 space-y-4">
        {filas.map(({ g, trust }) => (
          <li key={g.id} className="rounded-xl border border-slate-200 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold">{g.nombre_organizacion}</p>
                <p className="break-all font-mono text-xs text-slate-500">{g.wallet}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${g.estado_habilitacion === "habilitado" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>
                {g.estado_habilitacion === "habilitado" ? "Habilitado" : "Listo"}
              </span>
            </div>
            {g.estado_habilitacion === "listo" && (
              <div className="mt-4">
                {trust ? <AprobarGrupo grupoId={g.id} /> : <p className="text-sm text-amber-700">El grupo aún no activó su sello.</p>}
              </div>
            )}
            {g.estado_habilitacion === "habilitado" && (
              <div className="mt-4">
                <RevocarSello grupoId={g.id} nombre={g.nombre_organizacion} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </Marco>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Marco><h1 className="text-3xl font-bold">Habilitación de grupos</h1></Marco>}>
      <Contenido />
    </Suspense>
  );
}
