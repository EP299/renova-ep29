import Link from "next/link";

export type Accion = { href: string; titulo: string; detalle: string };

export default function Acciones({ acciones, encabezado, detalle }: { acciones: Accion[]; encabezado?: string; detalle?: string }) {
  return (
    <section className="mx-auto w-full max-w-3xl px-6 pb-10">
      {encabezado && <h2 className="text-lg font-semibold">{encabezado}</h2>}
      {detalle && <p className="mt-1 text-sm text-slate-600">{detalle}</p>}
      <ul className={`grid gap-4 sm:grid-cols-2 ${encabezado ? "mt-4" : ""}`}>
        {acciones.map((a) => (
          <li key={a.href}>
            <Link href={a.href} className="block h-full rounded-xl border border-slate-200 p-5 hover:border-emerald-600 hover:bg-emerald-50">
              <span className="font-semibold">{a.titulo}</span>
              <span className="mt-1 block text-sm text-slate-600">{a.detalle}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
