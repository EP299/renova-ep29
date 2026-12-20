import Link from "next/link";
import { Suspense } from "react";
import LogoutButton from "@/components/auth/LogoutButton";
import { getUsuario } from "@/lib/auth/session";
import { ROLES } from "@/lib/roles";

async function Usuario() {
  const u = await getUsuario().catch(() => null);
  if (!u) {
    return <Link href="/ingresar" className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800">Ingresar</Link>;
  }
  return (
    <div className="flex min-w-0 items-center gap-3 text-sm">
      <span className="min-w-0 leading-tight sm:truncate">
        <span className="block truncate font-medium sm:inline">{u.nombre}</span>
        <span className="hidden sm:inline"> · </span>
        <span className="block truncate text-xs text-slate-600 sm:inline sm:text-sm">{ROLES[u.rol].titulo}</span>
      </span>
      <LogoutButton />
    </div>
  );
}

export default function Header() {
  return (
    <header className="flex items-center justify-between gap-3 print:hidden border-b border-slate-200 px-4 py-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-4 sm:gap-6">
        <Link href="/" className="shrink-0 text-lg font-bold text-emerald-700">Renova</Link>
        <nav aria-label="Principal" className="flex items-center gap-3 text-sm text-slate-700 sm:gap-5">
          <Link href="/campanas" className="py-2 hover:text-emerald-700 hover:underline">Campañas</Link>
          <Link href="/verificar" className="py-2 hover:text-emerald-700 hover:underline">Verificar sello</Link>
        </nav>
      </div>
      <Suspense fallback={<span className="h-6" />}>
        <Usuario />
      </Suspense>
    </header>
  );
}
