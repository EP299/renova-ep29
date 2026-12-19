"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { cambiarActivo, cambiarRol } from "@/lib/dominio/admin";

// Server actions: el rol admin se verifica en el servidor (RNF-05).
export async function alternarActivo(formData: FormData): Promise<void> {
  const u = await requireRole("admin");
  const usuarioId = String(formData.get("usuarioId") ?? "");
  const activo = formData.get("activo") === "true";
  const r = await cambiarActivo(db(), u.id, usuarioId, activo);
  if (!r.ok) throw new Error(r.error);
  revalidatePath("/admin/usuarios");
  revalidatePath("/admin/auditoria");
}

export async function asignarRol(formData: FormData): Promise<void> {
  const u = await requireRole("admin");
  const usuarioId = String(formData.get("usuarioId") ?? "");
  const rol = String(formData.get("rol") ?? "");
  const r = await cambiarRol(db(), u.id, usuarioId, rol);
  if (!r.ok) throw new Error(r.error);
  revalidatePath("/admin/usuarios");
  revalidatePath("/admin/auditoria");
}
