import Link from "next/link";
import { ROLES } from "@/lib/roles";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-16">
      <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">Reciclando Sonrisas</p>
      <h1 className="mt-2 text-5xl font-bold">Renova</h1>
      <p className="mt-4 max-w-2xl text-lg text-slate-600">
        De la capacitación al financiamiento: donaciones protegidas en un escrow y verificables sobre Stellar.
      </p>
      <div className="mt-8 flex gap-3">
        <Link href="/ingresar" className="rounded-lg border border-emerald-700 px-5 py-2.5 font-medium text-emerald-800 hover:bg-emerald-50">Ingresar</Link>
        <Link href="/campanas" className="rounded-lg bg-emerald-700 px-5 py-2.5 font-medium text-white hover:bg-emerald-800">Ver campañas</Link>
        <Link href="/verificar" className="rounded-lg border border-slate-300 px-5 py-2.5 font-medium hover:bg-slate-50">Verificar un sello</Link>
      </div>
      <h2 className="mt-14 text-xl font-semibold">Entrar como</h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2">
        {Object.values(ROLES).map((r) => (
          <li key={r.path}>
            <Link href={r.path} className="block rounded-xl border border-slate-200 p-5 hover:border-emerald-600">
              <span className="font-semibold">{r.titulo}</span>
              <span className="mt-1 block text-sm text-slate-600">{r.detalle}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
