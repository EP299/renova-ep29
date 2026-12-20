import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { listarParametros, type ClaveParametro } from "@/lib/dominio/parametros";
import { guardarParametro } from "./actions";

const INFO: Record<ClaveParametro, { titulo: string; nota: string; soloLectura?: boolean }> = {
  presupuesto_minimo: {
    titulo: "Presupuesto mínimo (COP)",
    nota: "Entero entre 1.000 y 1.000.000.000. Solo afecta a las campañas que se carguen después del cambio.",
  },
  moneda_referencia: {
    titulo: "Moneda de referencia",
    nota: "Solo se admite COP.",
  },
  dias_alerta_transito: {
    titulo: "Alerta de donación en especie en tránsito (días)",
    nota: "Entero entre 1 y 365. RS recibe una alerta si una donación lleva más de estos días En tránsito.",
  },
  dias_alerta_validada: {
    titulo: "Alerta de donación en especie validada sin movimiento (días)",
    nota: "Entero entre 1 y 365. RS recibe una alerta si una donación validada lleva más de estos días sin avanzar.",
  },
  tasa_cop_usdc: {
    titulo: "Tasa COP por USDC",
    nota: "Número mayor que 0 y hasta 100000, con hasta 4 decimales. Solo afecta a los escrows NUEVOS: las campañas con escrow conservan su tasa congelada.",
  },
};

export default function Page() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16"><h1 className="text-3xl font-bold">Parámetros</h1></main>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  await connection();
  await requireRole("admin");
  const parametros = await listarParametros(db());
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">
      <h1 className="text-3xl font-bold">Parámetros</h1>
      <p className="mt-2 text-slate-600">Valores globales del sistema. Cada cambio queda en la auditoría.</p>
      <div className="mt-6 space-y-6">
        {parametros.map((p) => (
          <form key={p.clave} action={guardarParametro} className="rounded border border-slate-200 p-4">
            <input type="hidden" name="clave" value={p.clave} />
            <label htmlFor={p.clave} className="block font-medium">{INFO[p.clave].titulo}</label>
            <p className="mt-1 text-sm text-slate-500">{INFO[p.clave].nota}</p>
            <p className="mt-1 text-sm">Valor actual: <span className="font-mono">{p.valor}</span></p>
            <div className="mt-3 flex items-center gap-3">
              <input
                id={p.clave}
                name="valor"
                defaultValue={p.valor}
                required
                className="rounded border border-slate-300 px-3 py-1.5 font-mono text-sm"
              />
              <button type="submit" className="text-emerald-700 underline">Guardar</button>
            </div>
          </form>
        ))}
      </div>
    </main>
  );
}
