// Portadas de las campañas de demo (#81): fotos libres de Unsplash (sin personas), guardadas en la tabla imagen.
// Solo se adjunta a campañas que aún no tienen portada; si el grupo sube la suya después, no se toca.
// Créditos en el README ("Créditos de las imágenes de demo").
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DIR = fileURLToPath(new URL("../demo-imagenes/", import.meta.url));

export const PORTADAS = [
  { patron: "Huerta comunitaria%", archivo: "portada-huerta.jpg" },
  { patron: "Biblioteca móvil%", archivo: "portada-biblioteca.jpg" },
  { patron: "Uniformes y balones%", archivo: "portada-balones.jpg" },
  { patron: "Tambores y equipo de sonido%", archivo: "portada-tambores.jpg" },
  { patron: "Reciclaje textil%", archivo: "portada-textil.jpg" },
  { patron: "Taller de lutería%", archivo: "portada-luteria.jpg" },
];

/** Devuelve cuántas portadas adjuntó. No falla si falta un archivo: lo avisa y sigue. */
export async function adjuntarPortadas(client, warn = () => {}) {
  let n = 0;
  for (const p of PORTADAS) {
    const { rows } = await client.query(
      `SELECT c.id, g.usuario_id FROM campana c JOIN grupo g ON g.id = c.grupo_id
       WHERE c.portada_id IS NULL AND c.titulo LIKE $1`,
      [p.patron],
    );
    if (rows.length === 0) continue;
    let datos;
    try { datos = readFileSync(DIR + p.archivo); } catch { warn(`Portada de demo no encontrada: ${p.archivo}`); continue; }
    const sha = createHash("sha256").update(datos).digest("hex");
    for (const c of rows) {
      const { rows: img } = await client.query(
        "INSERT INTO imagen (datos, mime, sha256, bytes, subida_por, consentimiento) VALUES ($1,'image/jpeg',$2,$3,$4,true) RETURNING id",
        [datos, sha, datos.length, c.usuario_id],
      );
      await client.query("UPDATE campana SET portada_id = $2 WHERE id = $1", [c.id, img[0].id]);
      n++;
    }
  }
  return n;
}
