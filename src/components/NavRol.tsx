"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { EnlaceNav, GrupoNav, ItemNav } from "@/lib/roles";

const esGrupo = (i: ItemNav): i is GrupoNav => "hijos" in i;

/** El primer enlace (panel) solo coincide en su ruta exacta; el resto, también en sus subrutas. */
function activo(ruta: string, e: EnlaceNav, esPanel: boolean) {
  return esPanel ? ruta === e.href : ruta === e.href || ruta.startsWith(e.href + "/");
}

const base = "whitespace-nowrap rounded-md px-2.5 py-2 text-sm";
const claseEnlace = (on: boolean) =>
  `${base} ${on ? "bg-emerald-50 font-semibold text-emerald-800" : "text-slate-700 hover:bg-slate-100 hover:text-emerald-800"}`;

/**
 * Menú del encabezado (#84, Fase 2): escritorio con secciones desplegables, móvil con botón "Menú".
 * El estado abierto se guarda junto con la ruta en que se abrió, así se cierra solo al navegar.
 */
export default function NavRol({ items, etiqueta }: { items: ItemNav[]; etiqueta: string }) {
  const ruta = usePathname();
  const idPanel = useId();
  const raiz = useRef<HTMLDivElement>(null);
  // "movil" o el nombre de la sección abierta, atado a la ruta en que se abrió.
  const [abierto, setAbierto] = useState<{ ruta: string; id: string } | null>(null);
  const actual = abierto && abierto.ruta === ruta ? abierto.id : null;
  const alternar = (id: string) => setAbierto(actual === id ? null : { ruta, id });

  useEffect(() => {
    if (!actual) return;
    const fuera = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAbierto(null);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(null);
    };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [actual]);

  const hojas = items.flatMap((i) => (esGrupo(i) ? i.hijos : [i]));
  const seccionActiva = items.find((i) => (esGrupo(i) ? i.hijos.some((h) => activo(ruta, h, false)) : activo(ruta, i, i === items[0])));
  const hojaActiva = hojas.find((h) => activo(ruta, h, h === items[0]));

  // Menús cortos y sin secciones (p. ej. el público) se muestran en línea también en móvil.
  const corto = items.length <= 3 && !items.some(esGrupo);

  return (
    <div ref={raiz} className="relative">
      {/* Escritorio */}
      <nav aria-label={etiqueta} className={`items-center gap-1 ${corto ? "flex" : "hidden md:flex"}`}>
        {items.map((i, n) => {
          if (!esGrupo(i)) {
            const on = activo(ruta, i, n === 0);
            return (
              <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} className={claseEnlace(on)}>
                {i.label}
              </Link>
            );
          }
          const on = i === seccionActiva;
          const abiertoAqui = actual === i.label;
          return (
            <div key={i.label} className="relative">
              <button
                type="button"
                aria-expanded={abiertoAqui}
                aria-haspopup="true"
                onClick={() => alternar(i.label)}
                className={`${claseEnlace(on)} inline-flex items-center gap-1`}
              >
                {i.label}
                <span aria-hidden className={`text-xs transition-transform ${abiertoAqui ? "rotate-180" : ""}`}>▾</span>
              </button>
              {abiertoAqui && (
                <ul className="absolute left-0 top-full z-30 mt-1 min-w-48 rounded-xl border border-emerald-100 bg-white p-1 shadow-lg">
                  {i.hijos.map((h) => {
                    const hOn = activo(ruta, h, false);
                    return (
                      <li key={h.href}>
                        <Link href={h.href} aria-current={hOn ? "page" : undefined} className={`block ${claseEnlace(hOn)}`}>
                          {h.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      {/* Móvil */}
      <div className={corto ? "hidden" : "md:hidden"}>
        <button
          type="button"
          aria-expanded={actual === "movil"}
          aria-controls={idPanel}
          onClick={() => alternar("movil")}
          className="inline-flex w-full items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-sm font-medium text-emerald-900"
        >
          <span className="truncate">
            Menú{hojaActiva ? <span className="font-normal text-slate-600"> · {hojaActiva.label}</span> : null}
          </span>
          <span aria-hidden>{actual === "movil" ? "✕" : "☰"}</span>
        </button>
        {actual === "movil" && (
          <nav id={idPanel} aria-label={etiqueta} className="mt-1 rounded-xl border border-emerald-100 bg-white p-2 shadow-md">
            <ul className="flex flex-col">
              {items.map((i, n) =>
                esGrupo(i) ? (
                  <li key={i.label} className="mt-1 border-t border-emerald-50 pt-1 first:mt-0 first:border-0 first:pt-0">
                    <p className="px-2.5 pb-0.5 pt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{i.label}</p>
                    <ul>
                      {i.hijos.map((h) => {
                        const hOn = activo(ruta, h, false);
                        return (
                          <li key={h.href}>
                            <Link href={h.href} aria-current={hOn ? "page" : undefined} className={`block ${claseEnlace(hOn)}`}>
                              {h.label}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ) : (
                  <li key={i.href}>
                    <Link href={i.href} aria-current={activo(ruta, i, n === 0) ? "page" : undefined} className={`block ${claseEnlace(activo(ruta, i, n === 0))}`}>
                      {i.label}
                    </Link>
                  </li>
                ),
              )}
            </ul>
          </nav>
        )}
      </div>
    </div>
  );
}
