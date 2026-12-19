import pg from "pg";

function sslParaUrl(url) {
  const host = new URL(url).hostname;
  const local = host === "localhost" || host === "127.0.0.1" || host.endsWith(".railway.internal");
  return local ? undefined : { rejectUnauthorized: false };
}

// Conecta con reintentos (5 intentos, 3 s entre ellos). Devuelve un pg.Client conectado.
export async function conectar(url, { intentos = 5, esperaMs = 3000 } = {}) {
  let ultimo;
  for (let i = 1; i <= intentos; i++) {
    const client = new pg.Client({
      connectionString: url,
      connectionTimeoutMillis: 10000,
      ssl: sslParaUrl(url),
    });
    try {
      console.log(`Conectando a la base de datos (intento ${i}/${intentos})...`);
      await client.connect();
      return client;
    } catch (err) {
      ultimo = err;
      console.error(`Intento ${i} fallido: ${err.message}`);
      await client.end().catch(() => {});
      if (i < intentos) await new Promise((r) => setTimeout(r, esperaMs));
    }
  }
  throw new Error(`No se pudo conectar tras ${intentos} intentos: ${ultimo?.message}`);
}
