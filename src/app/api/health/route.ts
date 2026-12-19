import { connection } from "next/server";

export async function GET() {
  await connection();
  return Response.json({ ok: true, servicio: "renova", red: process.env.STELLAR_NETWORK ?? "testnet" });
}
