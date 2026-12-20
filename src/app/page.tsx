import Link from "next/link";
import { ROLES } from "@/lib/roles";

const PASOS = [
  { titulo: "Se capacitan y reciben el Sello", detalle: "Las organizaciones completan sus cursos y reciben el Sello Renova, verificable en Stellar." },
  { titulo: "Donas y el dinero queda en escrow", detalle: "Tu aporte en USDC queda retenido en un escrow y solo se libera por hitos." },
  { titulo: "Se libera con evidencia", detalle: "Cada hito se paga cuando hay evidencia aprobada. Todo se puede auditar sin cuenta." },
];

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-16">
      <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">Reciclando Sonrisas</p>
      <h1 className="mt-2 text-5xl font-bold">Renova</h1>
      <p className="mt-4 max-w-2xl text-lg text-slate-700">
        De la capacitación al financiamiento: donaciones protegidas en un escrow y verificables sobre Stellar.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/campanas" className="rounded-lg bg-emerald-700 px-5 py-2.5 font-medium text-white hover:bg-emerald-800">Ver campañas</Link>
        <Link href="/verificar" className="rounded-lg border border-slate-300 px-5 py-2.5 font-medium hover:bg-slate-50">Verificar un sello</Link>
      </div>
      <h2 className="mt-14 text-xl font-semibold">Cómo funciona</h2>
      <ol className="mt-4 grid gap-4 sm:grid-cols-3">
        {PASOS.map((p, i) => (
          <li key={p.titulo} className="rounded-xl bg-emerald-50 p-5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-700 text-sm font-bold text-white">{i + 1}</span>
            <p className="mt-3 font-semibold">{p.titulo}</p>
            <p className="mt-1 text-sm text-slate-700">{p.detalle}</p>
          </li>
        ))}
      </ol>
      <h2 className="mt-14 text-xl font-semibold">Entrar como</h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2">
        {Object.values(ROLES).map((r) => (
          <li key={r.path}>
            <Link href={r.path} className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-5 hover:border-emerald-600 hover:bg-emerald-50">
              <span>
                <span className="font-semibold">{r.titulo}</span>
                <span className="mt-1 block text-sm text-slate-600">{r.detalle}</span>
              </span>
              <span aria-hidden className="text-xl text-slate-400 group-hover:text-emerald-700">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
