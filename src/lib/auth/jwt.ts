// JWT puro (sin alias '@/') para poder probarlo con node. HS256 con jose.
import { SignJWT, jwtVerify } from "jose";

export type Audiencia = "session" | "nonce" | "registro";

export function secretKey(secret: string | undefined): Uint8Array {
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET no está definida o tiene menos de 32 caracteres.");
  }
  return new TextEncoder().encode(secret);
}

export async function signToken(
  payload: Record<string, unknown>,
  secret: string | undefined,
  aud: Audiencia,
  expiresIn: string,
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(aud)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(secretKey(secret));
}

/** Devuelve el payload o null si la firma, la expiración o la audiencia no son válidas. */
export async function verifyToken(
  token: string | undefined,
  secret: string | undefined,
  aud: Audiencia,
): Promise<Record<string, unknown> | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), { algorithms: ["HS256"], audience: aud });
    return payload as Record<string, unknown>;
  } catch {
    return null;
  }
}
