import Link from "next/link";

export type Accion = { href: string; titulo: string; detalle: string };

export default function Acciones({ acciones }: { acciones: Accion[] }) {
  return (
    <ul className="mx-auto grid w-full max-w-3xl gap-4 px-6 pb-16 sm:grid-cols-2">
      {acciones.map((a) => (
        <li key={a.href}>
          <Link href={a.href} className="block rounded-xl border border-slate-200 p-5 hover:border-emerald-600">
            <span className="font-semibold">{a.titulo}</span>
            <span className="mt-1 block text-sm text-slate-600">{a.detalle}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
