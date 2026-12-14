/** Cookie de sesión: guarda el JWT del backend. HttpOnly: el JS del navegador no la ve. */
export const SESSION_COOKIE = "session";

export function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

/** Solo rutas internas: evita redirecciones abiertas tras el login. */
export function safeNextPath(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//")) {
    return "/";
  }
  return next;
}
