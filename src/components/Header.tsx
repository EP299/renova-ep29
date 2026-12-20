import Link from "next/link";
import { Suspense } from "react";
import LogoutButton from "@/components/auth/LogoutButton";
import { getUsuario } from "@/lib/auth/session";
import NavRol from "@/components/NavRol";
import { NAV_PUBLICA, NAV_ROL, ROLES } from "@/lib/roles";

async function Usuario() {
  const u = await getUsuario().catch(() => null);
  if (!u) {
    return <Link href="/ingresar" className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800">Ingresar</Link>;
  }
  return (
    <div className="flex min-w-0 shrink-0 items-center gap-3 text-sm sm:max-w-[45%] lg:max-w-[22rem]">
      <span className="min-w-0 leading-tight sm:truncate">
        <span className="block truncate font-medium sm:inline">{u.nombre}</span>
        <span className="hidden sm:inline"> · </span>
        <span className="block truncate text-xs text-slate-600 sm:inline sm:text-sm">{ROLES[u.rol].titulo}</span>
      </span>
      <LogoutButton />
    </div>
  );
}

/** Con sesión: el logo lleva al panel del rol y el menú es el del rol. Sin sesión: menú público. */
async function Menu() {
  const u = await getUsuario().catch(() => null);
  return (
    <>
      <Link href={u ? ROLES[u.rol].path : "/"} className="shrink-0 font-display text-2xl font-bold text-emerald-800">Renova</Link>
      <div className={`order-last w-full min-w-0 ${u?.rol === "rs" ? "xl:order-none xl:w-auto xl:flex-1" : "sm:order-none sm:w-auto sm:flex-1"}`}>
        <NavRol enlaces={u ? NAV_ROL[u.rol] : NAV_PUBLICA} etiqueta={u ? `Menú de ${ROLES[u.rol].titulo}` : "Principal"} />
      </div>
    </>
  );
}

export default function Header() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 print:hidden border-b border-emerald-100 bg-white px-4 py-2 sm:px-6 sm:py-3">
      <Suspense fallback={<Link href="/" className="shrink-0 font-display text-2xl font-bold text-emerald-800">Renova</Link>}>
        <Menu />
      </Suspense>
      <Suspense fallback={<span className="h-6" />}>
        <Usuario />
      </Suspense>
    </header>
  );
}
