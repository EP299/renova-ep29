// Migas de pan y botón "Volver" (#84): salen de la URL, no inventan niveles y llevan siempre a una página real.
import { construirMigas, destinoVolver } from "../src/lib/migas.ts";

const ID = "7faf7de3-64a4-43fd-b2d2-dc843bbc5450";
const res = [];
const check = (nombre, fn) => { try { fn(); res.push([true, nombre]); } catch (e) { res.push([false, `${nombre} -> ${e.message}`]); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: esperado ${JSON.stringify(b)}, obtenido ${JSON.stringify(a)}`); };
const txt = (r) => construirMigas(r).map((m) => m.label).join(" > ");

check("1. portada, paneles e ingreso no llevan migas", () => {
  for (const r of ["/", "/grupo", "/rs", "/donador", "/admin", "/ingresar", "/registro"]) eq(construirMigas(r), [], r);
});
check("2. campaña pública: Inicio > Campañas > Campaña > Transparencia", () => {
  eq(txt(`/campanas/${ID}/transparencia`), "Inicio > Campañas > Campaña > Transparencia", "ruta");
  eq(construirMigas(`/campanas/${ID}/transparencia`).map((m) => m.href), ["/", "/campanas", `/campanas/${ID}`, null], "enlaces");
});
check("3. dentro de un panel la ruta empieza en el panel", () => {
  eq(txt("/grupo/progreso"), "Panel del grupo > Mi progreso", "grupo");
  eq(txt(`/rs/campanas/${ID}`), "Panel de RS > Campañas > Revisión", "rs");
  eq(txt("/admin/usuarios"), "Panel de administración > Usuarios", "admin");
});
check("4. niveles que no son página se muestran sin enlace", () => {
  const m = construirMigas(`/donador/donar/${ID}`);
  eq(m.map((x) => x.label), ["Panel del donador", "Donar", "Aportar"], "etiquetas");
  eq(m.map((x) => x.href), ["/donador", null, null], "enlaces");
});
check("5. el botón Volver apunta al último nivel anterior que sea página", () => {
  eq(destinoVolver(construirMigas(`/donador/donar/${ID}`))?.href, "/donador", "donar");
  eq(destinoVolver(construirMigas(`/grupo/campanas/${ID}/evidencias`))?.href, `/grupo/campanas/${ID}`, "evidencias");
  eq(destinoVolver(construirMigas("/verificar"))?.href, "/", "verificar");
});
check("6. rutas desconocidas no inventan migas y las barras finales no importan", () => {
  eq(construirMigas("/no-existe/x"), [], "desconocida");
  eq(txt("/campanas/"), "Inicio > Campañas", "barra final");
});
check("7. toda miga con enlace apunta a una ruta que empieza en /", () => {
  for (const r of ["/rs/cursos/" + ID, "/donador/especie/" + ID + "/constancia", "/organizaciones/" + ID]) {
    for (const m of construirMigas(r)) if (m.href && !m.href.startsWith("/")) throw new Error(m.href);
  }
});

let f = 0;
for (const [ok, n] of res) { console.log(`${ok ? "OK  " : "FAIL"} ${n}`); if (!ok) f++; }
console.log(`\n${res.length - f}/${res.length} pruebas pasaron`);
process.exit(f ? 1 : 0);
