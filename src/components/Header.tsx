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
    <div className="flex items-center gap-3 text-sm">
      <span><span className="font-medium">{u.nombre}</span> · <span className="text-slate-600">{ROLES[u.rol].titulo}</span></span>
      <LogoutButton />
    </div>
  );
}

export default function Header() {
  return (
    <header className="flex items-center justify-between border-b border-slate-200 px-6 py-3">
      <Link href="/" className="font-bold text-emerald-700">Renova</Link>
      <Suspense fallback={<span className="h-6" />}>
        <Usuario />
      </Suspense>
    </header>
  );
}
