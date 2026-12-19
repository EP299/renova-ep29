import { conectar } from "./lib/connect.mjs";
import { migrate } from "./lib/db.mjs";

if (!process.env.DATABASE_URL) {
  console.error("Error: falta la variable de entorno DATABASE_URL.");
  process.exit(1);
}

let client;
try {
  client = await conectar(process.env.DATABASE_URL);
  const nuevas = await migrate(client);
  console.log(nuevas.length ? `Migraciones aplicadas: ${nuevas.join(", ")}` : "Sin migraciones pendientes.");
  await client.end();
} catch (err) {
  console.error(`Error en migración: ${err.message}`);
  await client?.end().catch(() => {});
  process.exit(1);
}
