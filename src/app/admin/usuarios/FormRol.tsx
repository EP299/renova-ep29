"use client";

import { ETIQUETA_ROL, ROLES, type RolAdmin } from "@/lib/dominio/admin";
import { asignarRol } from "./actions";

// Cambio de rol con confirmación antes de enviar.
export function FormRol({ usuarioId, nombre, rol }: { usuarioId: string; nombre: string; rol: RolAdmin }) {
  return (
    <form
      action={asignarRol}
      onSubmit={(e) => {
        const nuevo = (e.currentTarget.elements.namedItem("rol") as HTMLSelectElement).value;
        if (nuevo === rol || !confirm(`¿Cambiar el rol de ${nombre} a ${ETIQUETA_ROL[nuevo as RolAdmin]}?`)) {
          e.preventDefault();
        }
      }}
      className="flex items-center gap-2"
    >
      <input type="hidden" name="usuarioId" value={usuarioId} />
      <select name="rol" defaultValue={rol} className="rounded border border-slate-300 px-2 py-1 text-sm">
        {ROLES.map((r) => (
          <option key={r} value={r}>{ETIQUETA_ROL[r]}</option>
        ))}
      </select>
      <button type="submit" className="rounded bg-slate-800 px-2 py-1 text-xs text-white">Cambiar</button>
    </form>
  );
}
