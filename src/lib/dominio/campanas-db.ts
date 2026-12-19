import { db } from "@/lib/db";
import type { Ejecutor } from "./campanas";

/** Ejecuta fn con una única conexión del pool (necesario para transacciones). */
export async function conConexion<T>(fn: (c: Ejecutor) => Promise<T>): Promise<T> {
  const c = await db().connect();
  try {
    return await fn(c as unknown as Ejecutor);
  } finally {
    c.release();
  }
}
