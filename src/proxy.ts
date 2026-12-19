import { NextResponse, type NextRequest } from "next/server";
import { verifyToken } from "@/lib/auth/jwt";

// Solo verifica el JWT; la comprobación en BD (usuario activo, rol) ocurre en servidor.
export async function proxy(request: NextRequest) {
  const token = request.cookies.get("renova_session")?.value;
  if (await verifyToken(token, process.env.AUTH_SECRET, "session")) return NextResponse.next();
  return NextResponse.redirect(new URL("/ingresar", request.url));
}

export const config = {
  matcher: ["/grupo/:path*", "/rs/:path*", "/donador/:path*", "/admin/:path*"],
};
