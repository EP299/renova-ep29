import { Pool } from "pg";

// Pool único por proceso (también entre recargas en desarrollo).
const g = globalThis as unknown as { __renovaPool?: Pool };

function ssl(url: string) {
  const host = new URL(url).hostname;
  const local = host === "localhost" || host === "127.0.0.1" || host.endsWith(".railway.internal");
  return local ? undefined : { rejectUnauthorized: false };
}

export function db(): Pool {
  if (!g.__renovaPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL no está definida.");
    g.__renovaPool = new Pool({ connectionString: url, ssl: ssl(url), max: 5, connectionTimeoutMillis: 10000 });
  }
  return g.__renovaPool;
}
