import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ETIQUETA_ESPECIE, listarEspecie } from "@/lib/dominio/especie";
import ValidarEspecie from "./AccionesRS";

async function Contenido() {
  await connection();
  await requireRole("rs");
  const nuevas = await listarEspecie(db(), { estados: ["registrada"] });
  const resto = (await listarEspecie(db())).filter((d) => d.estado !== "registrada");
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <h1 className="text-3xl font-bold">Donaciones en especie</h1>
      <p className="mt-2 text-sm text-slate-600">Valida o rechaza lo que registran los donadores. El valor en especie es una estimación y no se suma a los aportes en USDC.</p>
      <h2 className="mt-8 text-xl font-semibold">Por revisar ({nuevas.length})</h2>
      {nuevas.length === 0 && <p className="mt-2 text-slate-600">No hay donaciones por revisar.</p>}
      <ul className="mt-4 space-y-4">
        {nuevas.map((d) => (
          <li key={d.id} className="rounded-xl border border-slate-200 p-5">
            <p className="font-semibold">{d.descripcion}</p>
            <p className="text-sm text-slate-600">{d.campanaTitulo} · {d.donador} · {d.municipio ?? "—"} · cantidad {d.cantidad}</p>
            <p className="text-sm">Valor estimado por el donador: {d.valorEstimado?.toLocaleString("es-CO")} COP</p>
            <div className="mt-3"><ValidarEspecie id={d.id} valorEstimado={d.valorEstimado ?? 0} /></div>
          </li>
        ))}
      </ul>
      {resto.length > 0 && (
        <>
          <h2 className="mt-10 text-xl font-semibold">Historial</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {resto.map((d) => (
              <li key={d.id} className="rounded-lg border border-slate-200 px-4 py-2">
                <span className="font-medium">{d.descripcion}</span> · {d.campanaTitulo} · <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{ETIQUETA_ESPECIE[d.estado]}</span>
                {d.valorValidado != null && <> · {d.valorValidado.toLocaleString("es-CO")} COP</>}
                {d.motivo && <> · {d.motivo}</>}
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={null}><Contenido /></Suspense>;
}
