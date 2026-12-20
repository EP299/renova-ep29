import Link from "next/link";
import { Suspense } from "react";
import LogoutButton from "@/components/auth/LogoutButton";
import { getUsuario } from "@/lib/auth/session";
import { ROLES } from "@/lib/roles";

async function Usuario() {
  const u = await getUsuario().catch(() => null);
  if (!u) {
    return <Link href="/ingresar" className="rounded-lg bg-emerald-700 px-3 py-1 text-sm font-medium text-white hover:bg-emerald-800">Ingresar</Link>;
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
      <Link href="/" className="shrink-0 font-bold text-emerald-700">Renova</Link>
      <Suspense fallback={<span className="h-6" />}>
        <Usuario />
      </Suspense>
    </header>
  );
}
