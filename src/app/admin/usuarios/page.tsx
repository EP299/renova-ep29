import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ETIQUETA_ROL, acortarWallet, listarUsuarios } from "@/lib/dominio/admin";
import { alternarActivo } from "./actions";
import { FormRol } from "./FormRol";

export default function Page() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-5xl flex-1 px-6 py-16"><h1 className="text-3xl font-bold">Usuarios</h1></main>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  await connection();
  const yo = await requireRole("admin");
  const usuarios = await listarUsuarios(db());
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-16">
      <h1 className="text-3xl font-bold">Usuarios</h1>
      <p className="mt-2 text-slate-600">Activa, desactiva y asigna roles. Cada cambio queda en la auditoría.</p>
      <div className="mt-6 overflow-x-auto"><table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="py-2">Nombre</th>
            <th>Rol</th>
            <th>Wallet</th>
            <th>Activo</th>
            <th>Creado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {usuarios.map((u) => (
            <tr key={u.id} className="border-b border-slate-100">
              <td className="py-3 font-medium">{u.nombre}{u.id === yo.id ? " (tú)" : ""}</td>
              <td>{ETIQUETA_ROL[u.rol]}</td>
              <td className="font-mono text-xs" title={u.wallet}>{acortarWallet(u.wallet)}</td>
              <td>{u.activo ? "Sí" : "No"}</td>
              <td>{new Date(u.creadoEn).toLocaleDateString("es")}</td>
              <td>
                <div className="flex flex-wrap items-center gap-3">
                  <FormRol usuarioId={u.id} nombre={u.nombre} rol={u.rol} />
                  {u.id !== yo.id && (
                    <form action={alternarActivo}>
                      <input type="hidden" name="usuarioId" value={u.id} />
                      <input type="hidden" name="activo" value={String(!u.activo)} />
                      <button type="submit" className="text-emerald-700 underline">
                        {u.activo ? "Desactivar" : "Activar"}
                      </button>
                    </form>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </main>
  );
}
