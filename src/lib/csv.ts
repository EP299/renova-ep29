// CSV para abrir en Excel o Google Sheets. Sin dependencias.

/** Un texto que empieza por = + - @ (o tabulador/retorno) se interpretaría como fórmula en Excel; se neutraliza con un apóstrofo. */
function celda(v: string | number | null | undefined): string {
  if (v == null) return "";
  let s = typeof v === "number" ? String(v) : v;
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Filas separadas por CRLF, campos por coma, con BOM UTF-8 para que Excel respete las tildes. */
export function aCsv(encabezados: string[], filas: (string | number | null | undefined)[][]): string {
  return "\uFEFF" + [encabezados, ...filas].map((f) => f.map(celda).join(",")).join("\r\n") + "\r\n";
}
