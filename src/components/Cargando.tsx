/** Indicador de carga compartido: se muestra mientras la página consulta la base de datos. */
export default function Cargando() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16" aria-busy="true">
      <p role="status" className="flex items-center gap-3 text-slate-600">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent" aria-hidden="true" />
        Cargando…
      </p>
    </main>
  );
}
