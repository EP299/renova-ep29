"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { EnlaceNav } from "@/lib/roles";

/** Enlaces del encabezado con la sección activa marcada. El primero (panel) solo coincide en su ruta exacta. */
export default function NavRol({ enlaces, etiqueta }: { enlaces: EnlaceNav[]; etiqueta: string }) {
  const ruta = usePathname();
  return (
    <nav aria-label={etiqueta} className="-mx-1 flex items-center gap-1 overflow-x-auto text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {enlaces.map((e, i) => {
        const activo = i === 0 ? ruta === e.href : ruta === e.href || ruta.startsWith(e.href + "/");
        return (
          <Link
            key={e.href}
            href={e.href}
            aria-current={activo ? "page" : undefined}
            className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-2 ${activo ? "bg-emerald-50 font-semibold text-emerald-800" : "text-slate-700 hover:bg-slate-100 hover:text-emerald-800"}`}
          >
            {e.label}
          </Link>
        );
      })}
    </nav>
  );
}
