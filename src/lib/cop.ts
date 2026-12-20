/** USDC -> COP con la tasa congelada de la campaña (COP por 1 USDC); null si no hay tasa válida. */
export function usdcACop(usdc: number, tasa: number | null | undefined): number | null {
  return tasa != null && Number.isFinite(tasa) && tasa > 0 ? usdc * tasa : null;
}

/** Texto "≈ $1.000.000 COP" para mostrar junto a un monto en USDC; null si la campaña no tiene tasa. */
export function textoCop(usdc: number, tasa: number | null | undefined): string | null {
  const cop = usdcACop(usdc, tasa);
  return cop == null ? null : `≈ $${Math.round(cop).toLocaleString("es-CO")} COP`;
}
