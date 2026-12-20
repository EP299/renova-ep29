import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import LineaTiempo from "@/components/especie/LineaTiempo";
import AccionEspecie from "@/components/especie/AccionEspecie";
import { ETIQUETA_ESPECIE, listarEspecie, movimientos } from "@/lib/dominio/especie";
import ConfirmarRecepcion from "./ConfirmarRecepcion";
import Cargando from "@/components/Cargando";

async function Contenido() {
  await connection();
  const u = await requireRole("grupo");
  const lista = (await listarEspecie(db(), { grupoUsuarioId: u.id })).filter((d) => d.estado !== "registrada" && d.estado !== "rechazada");
  const tiempos = new Map(await Promise.all(lista.map(async (d) => [d.id, await movimientos(db(), d.id, { conDetalle: true })] as const)));
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <h1 className="text-3xl font-bold">Donaciones en especie</h1>
      <p className="mt-2 text-sm text-slate-600">Lo que han donado a tus campañas. Cuando llegue, confirma la recepción con una foto o un acta; RS la revisa antes de darla por entregada.</p>
      {lista.length === 0 && <p className="mt-6 text-slate-600">Todavía no hay donaciones en especie validadas para tus campañas.</p>}
      <ul className="mt-6 space-y-4">
        {lista.map((d) => (
          <li key={d.id} className="rounded-xl border border-slate-200 p-5">
            <p className="font-semibold">{d.descripcion}</p>
            <p className="text-sm text-slate-600">{d.campanaTitulo} · {d.donador} · cantidad {d.cantidad}</p>
            <p className="mt-1 text-sm"><span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium">{ETIQUETA_ESPECIE[d.estado]}</span>
              {d.valorValidado != null && <> · {d.valorValidado.toLocaleString("es-CO")} COP (validado)</>}</p>
            <LineaTiempo movimientos={tiempos.get(d.id) ?? []} />
            {d.estado === "en_transito" && !d.recepcionConfirmada && <div className="mt-4"><ConfirmarRecepcion id={d.id} /></div>}
            {d.estado === "en_transito" && d.recepcionConfirmada && <p className="mt-3 text-sm text-amber-800">Recepción confirmada. Falta la revisión de RS.</p>}
            {d.estado === "entregada" && <div className="mt-3"><AccionEspecie id={d.id} estado="en_uso" etiqueta="Marcar en uso" /></div>}
          </li>
        ))}
      </ul>
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={<Cargando />}><Contenido /></Suspense>;
}
