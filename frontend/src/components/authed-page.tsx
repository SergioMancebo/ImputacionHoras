import Link from "next/link";
import type { ReactNode } from "react";

import { logoutAction } from "@/app/actions";
import { requireAdmin, requireUser } from "@/lib/auth";
import type { User } from "@/lib/types";

/**
 * Comprueba la sesión (y el rol, si hace falta) y pinta la cabecera común.
 * Lee cookies, así que siempre va dentro de un <Suspense>.
 */
export async function AuthedPage({
  adminOnly = false,
  children,
}: {
  adminOnly?: boolean;
  children: (user: User) => ReactNode;
}) {
  const user = adminOnly ? await requireAdmin() : await requireUser();
  return (
    <>
      <header className="header">
        <Link href="/" className="brand">
          Imputación de horas
        </Link>
        <nav aria-label="Principal">
          <Link href="/">Inicio</Link>
          <Link href="/resumen">Resumen</Link>
          {user.rol === "admin" && (
            <>
              <Link href="/admin/proyectos">Proyectos</Link>
              <Link href="/admin/usuarios">Usuarios</Link>
              <Link href="/admin/semanas">Semanas</Link>
              <Link href="/admin/imputaciones">Imputaciones</Link>
            </>
          )}
        </nav>
        <div className="who">
          <span>
            {user.nombre}
            {user.rol === "admin" && " (admin)"}
          </span>
          <form action={logoutAction}>
            <button type="submit" className="link">
              Cerrar sesión
            </button>
          </form>
        </div>
      </header>
      <main className="main">{children(user)}</main>
    </>
  );
}

export function PageLoading() {
  return <p className="main">Cargando…</p>;
}
