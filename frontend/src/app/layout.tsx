import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Imputación de horas",
  description: "Registro e imputación de horas por proyecto, capítulo y partida",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
