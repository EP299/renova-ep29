import { conectar } from "./lib/connect.mjs";
import { seed } from "./lib/db.mjs";

if (!process.env.DATABASE_URL) {
  console.error("Error: falta la variable de entorno DATABASE_URL.");
  process.exit(1);
}

const demo = process.env.SEED_DEMO === "true";
let client;
try {
  client = await conectar(process.env.DATABASE_URL);
  const resumen = await seed(client, { demo, simulado: demo && process.env.SEED_DEMO_SIMULADO === "true" });
  if (resumen) console.log("Demo:", JSON.stringify(resumen));
  console.log(`Seed completado${demo ? " (con datos demo)" : ""}.`);
  await client.end();
} catch (err) {
  console.error(`Error en seed: ${err.message}`);
  await client?.end().catch(() => {});
  process.exit(1);
}
