"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { construirMigas, destinoVolver } from "@/lib/migas";

/** Ruta clicable (escritorio) y enlace "Volver" (móvil) bajo el encabezado (#84). */
export default function Migas() {
  const migas = construirMigas(usePathname());
  if (migas.length === 0) return null;
  const volver = destinoVolver(migas);
  return (
    <div className="print:hidden border-b border-emerald-100 bg-emerald-50/50 px-4 py-2 text-sm sm:px-6">
      {volver && (
        <Link href={volver.href!} className="inline-flex min-h-8 items-center font-medium text-emerald-800 hover:underline sm:hidden">
          ← Volver a {volver.label}
        </Link>
      )}
      <nav aria-label="Ruta de navegación" className="hidden sm:block">
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-slate-600">
          {migas.map((m, i) => (
            <li key={i} className="flex items-center gap-1.5">
              {i > 0 && <span aria-hidden="true" className="text-slate-400">›</span>}
              {m.href ? (
                <Link href={m.href} className="text-emerald-800 hover:underline">{m.label}</Link>
              ) : (
                <span aria-current={i === migas.length - 1 ? "page" : undefined} className={i === migas.length - 1 ? "font-semibold text-slate-900" : ""}>{m.label}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}
