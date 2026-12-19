"use client";

export default function ImprimirBoton() {
  return (
    <button onClick={() => window.print()} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50 print:hidden">
      Imprimir / guardar PDF
    </button>
  );
}
