import Link from "next/link";
import { ROLES } from "@/lib/roles";

const PASOS = [
  { titulo: "Se capacitan y reciben el Sello", detalle: "Las organizaciones completan sus cursos y reciben el Sello Renova, verificable en Stellar." },
  { titulo: "Donas y el dinero queda en escrow", detalle: "Tu aporte en USDC queda retenido en un escrow y solo se libera por hitos." },
  { titulo: "Se libera con evidencia", detalle: "Cada hito se paga cuando hay evidencia aprobada. Todo se puede auditar sin cuenta." },
];

// Cifras de la presentación institucional de Reciclando Sonrisas (no son datos de esta plataforma).
const IMPACTO = [
  { n: "196", t: "estrategias y actividades realizadas" },
  { n: "9.220", t: "beneficios acumulados" },
  { n: "1.411", t: "voluntarios movilizados" },
  { n: "20.159", t: "kilogramos de residuos gestionados" },
  { n: "1.905", t: "árboles sembrados" },
];

export default function Home() {
  return (
    <main className="flex-1">
      <section className="relative overflow-hidden bg-emerald-900 text-white">
        <div className="mx-auto w-full max-w-4xl px-6 pb-24 pt-16">
          <p className="text-sm font-semibold uppercase tracking-widest text-emerald-300">Un programa de Reciclando Sonrisas</p>
          <h1 className="mt-3 text-6xl font-bold sm:text-7xl">Renova</h1>
          <p className="mt-4 max-w-2xl font-display text-2xl text-emerald-200 sm:text-3xl">De la capacitación al financiamiento.</p>
          <p className="mt-4 max-w-2xl text-lg text-emerald-50/90">
            Donaciones protegidas en un escrow y verificables sobre Stellar: cada peso se puede seguir hasta lo que financió.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/campanas" className="rounded-full bg-emerald-300 px-6 py-3 font-semibold text-emerald-950 hover:bg-emerald-200">Ver campañas</Link>
            <Link href="/verificar" className="rounded-full border border-emerald-300/70 px-6 py-3 font-semibold text-white hover:bg-white/10">Verificar un sello</Link>
            <a href="#entrar" className="rounded-full border border-emerald-300/70 px-6 py-3 font-semibold text-white hover:bg-white/10">Entrar como…</a>
          </div>
        </div>
        <svg aria-hidden="true" viewBox="0 0 1440 90" preserveAspectRatio="none" className="absolute bottom-0 left-0 h-14 w-full text-[var(--background)] sm:h-20" fill="currentColor">
          <path d="M0 50 C 240 100 480 100 720 60 C 960 20 1200 10 1440 55 L1440 90 L0 90 Z" />
        </svg>
      </section>

      <div className="mx-auto w-full max-w-4xl px-6 pb-4">
        <h2 className="mt-10 text-2xl font-semibold text-emerald-900">Cómo funciona</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-3">
          {PASOS.map((p, i) => (
            <li key={p.titulo} className="rounded-2xl bg-emerald-100/70 p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-700 font-display text-lg font-bold text-white">{i + 1}</span>
              <p className="mt-3 font-display text-lg font-semibold text-emerald-900">{p.titulo}</p>
              <p className="mt-1 text-sm text-slate-700">{p.detalle}</p>
            </li>
          ))}
        </ol>

        <h2 className="mt-14 text-2xl font-semibold text-emerald-900">El trabajo de Reciclando Sonrisas</h2>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {IMPACTO.map((x) => (
            <div key={x.t} className="rounded-2xl border border-emerald-200 bg-white p-4 text-center">
              <dt className="font-display text-3xl font-bold text-emerald-600">{x.n}</dt>
              <dd className="mt-1 text-xs text-slate-600">{x.t}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-xs text-slate-500">Cifras de la presentación institucional de la fundación.</p>

        <h2 id="entrar" className="mt-14 scroll-mt-4 text-2xl font-semibold text-emerald-900">Entrar como</h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {Object.values(ROLES).map((r) => (
            <li key={r.path}>
              <Link href={r.path} className="group flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm transition hover:border-emerald-500 hover:shadow-md">
                <span>
                  <span className="font-display text-lg font-semibold text-emerald-900">{r.titulo}</span>
                  <span className="mt-1 block text-sm text-slate-600">{r.detalle}</span>
                </span>
                <span aria-hidden className="text-xl text-emerald-300 group-hover:text-emerald-700">→</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
