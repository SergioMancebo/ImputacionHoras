"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", text: "Inicio" },
  { href: "/resumen", text: "Resumen" },
];
const ADMIN_LINKS = [
  { href: "/admin/proyectos", text: "Proyectos" },
  { href: "/admin/usuarios", text: "Usuarios" },
  { href: "/admin/envios", text: "Envíos" },
  { href: "/admin/imputaciones", text: "Imputaciones" },
];

export function MainNav({ admin }: { admin: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Principal">
      {[...LINKS, ...(admin ? ADMIN_LINKS : [])].map(({ href, text }) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
          {text}
        </Link>
      ))}
    </nav>
  );
}
