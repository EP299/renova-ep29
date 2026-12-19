const TONOS = ["from-emerald-200 to-teal-300", "from-sky-200 to-indigo-300", "from-amber-200 to-orange-300", "from-rose-200 to-pink-300"];

/** Imagen provisional hasta que los proyectos tengan foto propia. */
export default function Portada({ titulo, linea, alto = "h-36" }: { titulo: string; linea: string | null; alto?: string }) {
  const tono = TONOS[[...(linea ?? titulo)].reduce((s, ch) => s + ch.charCodeAt(0), 0) % TONOS.length];
  return (
    <div className={`flex ${alto} items-end bg-gradient-to-br ${tono} p-3`} role="img" aria-label={`Imagen de ${titulo}${linea ? `, ${linea}` : ""}`}>
      {linea && <span aria-hidden="true" className="rounded-full bg-white/80 px-2 py-0.5 text-xs text-slate-700">{linea}</span>}
    </div>
  );
}
