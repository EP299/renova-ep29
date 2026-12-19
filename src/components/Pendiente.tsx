import Link from "next/link";

export default function Pendiente({ titulo, detalle, aviso = true }: { titulo: string; detalle: string; aviso?: boolean }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">
      <Link href="/" className="text-sm text-emerald-700 hover:underline">← Inicio</Link>
      <h1 className="mt-4 text-3xl font-bold">{titulo}</h1>
      <p className="mt-2 text-slate-600">{detalle}</p>
      {aviso && <p className="mt-8 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">Sección en construcción.</p>}
    </main>
  );
}
