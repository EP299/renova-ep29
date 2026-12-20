// Migraciones y seed independientes del driver: client = { query(sql, params) }
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { seedDemo } from "./demo.mjs";
import { seedDemoSimulado } from "./demo-simulado.mjs";
import { adjuntarPortadas } from "./demo-portadas.mjs";

const MIGRATIONS_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "db",
  "migrations",
);

export async function migrate(client) {
  await client.query("SELECT pg_advisory_lock(727274)");
  try {
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (nombre text PRIMARY KEY, aplicada_en timestamptz NOT NULL DEFAULT now())",
    );
    const { rows } = await client.query("SELECT nombre FROM schema_migrations");
    const aplicadas = new Set(rows.map((r) => r.nombre));
    const archivos = (await readdir(MIGRATIONS_DIR))
      .filter((f) => f.endsWith(".sql"))
      .sort();
    const nuevas = [];
    for (const archivo of archivos) {
      if (aplicadas.has(archivo)) continue;
      const sql = await readFile(path.join(MIGRATIONS_DIR, archivo), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (nombre) VALUES ($1)", [archivo]);
        await client.query("COMMIT");
      } catch (err) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // no ocultar el error original
        }
        throw new Error(`Falló la migración ${archivo}: ${err.message}`);
      }
      nuevas.push(archivo);
    }
    return nuevas;
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock(727274)");
    } catch {
      // ignorar
    }
  }
}

const CURSOS = [
  ["Marketing digital", 1],
  ["Formulación de proyectos", 2],
  ["Contabilidad", 3],
];

// Valores propuestos, pregunta abierta del SRS (presupuesto mínimo y tasa fija).
const PARAMETROS = [
  ["presupuesto_minimo", "200000"],
  ["moneda_referencia", "COP"],
  ["tasa_cop_usdc", "4000"],
];

export async function upsertUsuario(client, rol, wallet, nombre, rolesAceptados = [rol]) {
  await client.query(
    "INSERT INTO usuario (rol, wallet, nombre) VALUES ($1, $2, $3) ON CONFLICT (wallet) DO NOTHING",
    [rol, wallet, nombre],
  );
  const { rows } = await client.query("SELECT id, rol FROM usuario WHERE wallet = $1", [wallet]);
  if (!rolesAceptados.includes(rows[0].rol)) {
    throw new Error(`La wallet ya existe con otro rol (${rows[0].rol}, se esperaba ${rol}).`);
  }
  return rows[0].id;
}

export async function seed(client, opts = {}) {
  const env = opts.env ?? process.env;
  const warn = opts.warn ?? console.warn;
  let resumenDemo = null;
  await client.query("BEGIN");
  try {
    for (const [nombre, orden] of CURSOS) {
      await client.query(
        "INSERT INTO curso (nombre, orden) VALUES ($1, $2) ON CONFLICT (nombre) DO NOTHING",
        [nombre, orden],
      );
    }
    for (const [clave, valor] of PARAMETROS) {
      await client.query(
        "INSERT INTO parametro (clave, valor) VALUES ($1, $2) ON CONFLICT (clave) DO NOTHING",
        [clave, valor],
      );
    }
    const adminWallet = env.SEED_ADMIN_WALLET;
    let adminId = null;
    if (adminWallet) adminId = await upsertUsuario(client, "admin", adminWallet, "Administrador");
    else warn("SEED_ADMIN_WALLET no definida: no se crea el usuario admin.");
    let rsId = null;
    const rsWallet = env.SEED_RS_WALLET;
    if (rsWallet && rsWallet === adminWallet) {
      // La wallet es única por usuario: si es la misma, el admin (que puede todo) actúa como RS.
      rsId = adminId;
      warn("SEED_RS_WALLET igual a SEED_ADMIN_WALLET: el admin actúa como RS (no se crea usuario rs aparte).");
    } else if (rsWallet) {
      // Si esa wallet ya era admin (p. ej. se cambió SEED_ADMIN_WALLET), el admin sigue actuando como RS.
      rsId = await upsertUsuario(client, "rs", rsWallet, "Reciclando Sonrisas", ["rs", "admin"]);
    }
    else warn("SEED_RS_WALLET no definida: no se crea el usuario rs.");

    if (opts.demo) {
      const grupoWallet = env.SEED_GRUPO_WALLET;
      if (!grupoWallet) {
        warn("SEED_GRUPO_WALLET no definida: no se crea el grupo demo.");
      } else {
        const grupoUserId = await upsertUsuario(client, "grupo", grupoWallet, "Responsable demo");
        await client.query(
          `INSERT INTO grupo (usuario_id, nombre_organizacion, estado_habilitacion)
           VALUES ($1, 'Colectivo demo Atlántico', 'en_formacion')
           ON CONFLICT (usuario_id) DO NOTHING`,
          [grupoUserId],
        );
        const { rows } = await client.query("SELECT id FROM grupo WHERE usuario_id = $1", [grupoUserId]);
        const grupoId = rows[0].id;
        const { rows: cursos } = await client.query("SELECT id, orden FROM curso ORDER BY orden");
        for (const curso of cursos) {
          const completado = curso.orden <= 2;
          await client.query(
            `INSERT INTO progreso_curso (grupo_id, curso_id, completado, fecha, marcado_por)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (grupo_id, curso_id) DO NOTHING`,
            [grupoId, curso.id, completado, completado ? new Date().toISOString() : null, completado ? rsId : null],
          );
        }
      }
      resumenDemo = await seedDemo(client, { env, warn, rsId });
      if (opts.simulado) resumenDemo.simulado = await seedDemoSimulado(client, { env, warn, rsId });
      resumenDemo.portadas = await adjuntarPortadas(client, warn);
    }
    await client.query("COMMIT");
    return resumenDemo;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // no ocultar el error original
    }
    throw err;
  }
}
