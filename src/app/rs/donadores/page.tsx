import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ETIQUETA_VERIFICACION, listarDonadores } from "@/lib/dominio/donadores";
import { rechazarDonador, verificarDonador } from "./actions";

export default function Page() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-4xl flex-1 px-6 py-16"><h1 className="text-3xl font-bold">Donadores</h1></main>}>
      <Contenido />
    </Suspense>
  );
}

const corta = (w: string) => (w.length > 12 ? `${w.slice(0, 6)}…${w.slice(-6)}` : w);

async function Contenido() {
  await connection();
  await requireRole("rs");
  const donadores = await listarDonadores(db());
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-16">
      <h1 className="text-3xl font-bold">Donadores</h1>
      <p className="mt-2 text-slate-600">Verifica a los donadores externos antes de que puedan donar.</p>
      {donadores.length === 0 ? (
        <p className="mt-6 text-slate-600">Aún no hay donadores registrados.</p>
      ) : (
        <div className="mt-6 overflow-x-auto"><table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2">Nombre</th>
              <th>Wallet</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {donadores.map((d) => (
              <tr key={d.id} className="border-b border-slate-100 align-top">
                <td className="py-3 font-medium">{d.nombre}</td>
                <td className="font-mono">{corta(d.wallet)}</td>
                <td>{ETIQUETA_VERIFICACION[d.estado]}</td>
                <td className="space-y-2 py-3">
                  {d.estado !== "verificado" && (
                    <form action={verificarDonador}>
                      <input type="hidden" name="donadorId" value={d.id} />
                      <button className="rounded bg-emerald-600 px-3 py-1 text-white hover:bg-emerald-700">Verificar</button>
                    </form>
                  )}
                  {d.estado !== "rechazado" && (
                    <form action={rechazarDonador} className="flex gap-2">
                      <input type="hidden" name="donadorId" value={d.id} />
                      <input
                        name="comentario"
                        required
                        minLength={5}
                        maxLength={300}
                        placeholder="Motivo del rechazo"
                        className="w-48 rounded border border-slate-300 px-2 py-1"
                      />
                      <button className="rounded border border-red-300 px-3 py-1 text-red-700 hover:bg-red-50">Rechazar</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </main>
  );
}
