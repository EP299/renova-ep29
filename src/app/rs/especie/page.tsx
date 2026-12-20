import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import Link from "next/link";
import { ETIQUETA_ESPECIE, anclasDeDonacion, donacionesDemoradas, evidenciaRecepcion, listarEspecie, movimientos } from "@/lib/dominio/especie";
import { urlTx } from "@/lib/explorer";
import AnclarEspecie from "@/components/especie/AnclarEspecie";
import { urlLectura } from "@/lib/storage";
import LineaTiempo from "@/components/especie/LineaTiempo";
import AccionEspecie from "@/components/especie/AccionEspecie";
import ValidarEspecie from "./AccionesRS";
import Cargando from "@/components/Cargando";

async function Contenido() {
  await connection();
  await requireRole("rs");
  const demoradas = await donacionesDemoradas(db());
  const nuevas = await listarEspecie(db(), { estados: ["registrada"] });
  const todas = await listarEspecie(db());
  const porAceptar = todas.filter((d) => d.estado === "en_transito" && d.recepcionConfirmada);
  const urls = new Map<string, string>();
  for (const d of porAceptar) {
    const ev = await evidenciaRecepcion(db(), d.id);
    if (ev) { try { urls.set(d.id, await urlLectura(ev.key)); } catch { /* almacenamiento no disponible */ } }
  }
  const tiempos = new Map(await Promise.all(todas.filter((d) => d.estado !== "registrada").map(async (d) => [d.id, await movimientos(db(), d.id, { conDetalle: true })] as const)));
  const anclas = new Map(await Promise.all(todas.filter((d) => ["validada", "en_transito", "entregada", "en_uso"].includes(d.estado)).map(async (d) => [d.id, await anclasDeDonacion(db(), d.id)] as const)));
  const resto = todas.filter((d) => d.estado !== "registrada" && !porAceptar.includes(d));
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <h1 className="text-3xl font-bold">Donaciones en especie</h1>
      <p className="mt-2 text-sm text-slate-600">Valida o rechaza lo que registran los donadores. El valor en especie es una estimación y no se suma a los aportes en USDC.</p>
      {demoradas.length > 0 && (
        <section id="demoradas" className="mt-8 rounded-xl border border-amber-300 bg-amber-50 p-5">
          <h2 className="text-xl font-semibold text-amber-900">Demoradas ({demoradas.length})</h2>
          <p className="mt-1 text-sm text-amber-900">Llevan más días sin avanzar que el umbral configurado. Puedes escribirle al donador o al grupo, o cancelarlas con motivo.</p>
          <ul className="mt-3 space-y-2 text-sm">
            {demoradas.map((d) => (
              <li key={d.id}>
                <span className="font-medium">{d.descripcion}</span> · {d.campanaTitulo} · {d.estado === "en_transito" ? "En tránsito" : "Validada"} hace {d.dias} días (umbral {d.umbral})
              </li>
            ))}
          </ul>
        </section>
      )}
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
      <h2 className="mt-10 text-xl font-semibold">Entregas por aceptar ({porAceptar.length})</h2>
      {porAceptar.length === 0 && <p className="mt-2 text-slate-600">No hay recepciones por revisar.</p>}
      <ul className="mt-4 space-y-4">
        {porAceptar.map((d) => (
          <li key={d.id} className="rounded-xl border border-slate-200 p-5">
            <p className="font-semibold">{d.descripcion}</p>
            <p className="text-sm text-slate-600">{d.campanaTitulo} · {d.donador} · {d.municipio ?? "—"}</p>
            {urls.get(d.id) ? <a href={urls.get(d.id)} target="_blank" rel="noopener noreferrer" className="text-sm text-emerald-700 underline">Ver la evidencia (revisa que no haya rostros de menores ni datos personales)</a> : <p className="text-sm text-slate-500">La evidencia no está disponible ahora.</p>}
            <LineaTiempo movimientos={tiempos.get(d.id) ?? []} />
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <AccionEspecie id={d.id} estado="entregada" etiqueta="Aceptar entrega" />
              <AccionEspecie id={d.id} ruta={`/api/especie/${d.id}/devolver`} etiqueta="Devolver al grupo" campos={["motivo"]} variante="peligro" />
            </div>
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
                {(d.estado === "entregada" || d.estado === "en_uso") && <> · <Link className="text-emerald-700 underline" href={`/donador/especie/${d.id}/constancia`}>Constancia</Link></>}
                <LineaTiempo movimientos={tiempos.get(d.id) ?? []} />
                {anclas.has(d.id) && (
                  <div className="mt-2 space-y-1 text-xs">
                    {(anclas.get(d.id) ?? []).map((a) => (
                      <p key={a.paso}>Ancla de {a.paso === "validacion" ? "validación" : "entrega"}: <a className="break-all font-mono text-emerald-700 underline" href={urlTx(a.txHash)} target="_blank" rel="noopener noreferrer">{a.txHash.slice(0, 12)}…</a> {a.coincide ? "· coincide con el registro" : "· ¡el registro cambió después del ancla!"}</p>
                    ))}
                    <div className="flex flex-wrap gap-2">
                      {!(anclas.get(d.id) ?? []).some((a) => a.paso === "validacion") && <AnclarEspecie id={d.id} paso="validacion" />}
                      {["entregada", "en_uso"].includes(d.estado) && !(anclas.get(d.id) ?? []).some((a) => a.paso === "entrega") && <AnclarEspecie id={d.id} paso="entrega" />}
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={<Cargando />}><Contenido /></Suspense>;
}
