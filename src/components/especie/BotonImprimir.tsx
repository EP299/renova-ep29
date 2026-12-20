"use client";

export default function BotonImprimir() {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 print:hidden">
      Imprimir o guardar como PDF
    </button>
  );
}
