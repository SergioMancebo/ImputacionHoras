import { Suspense } from "react";

import { safeNextPath } from "@/lib/session";

import { LoginForm } from "./login-form";

async function LoginFormWithNext({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  return <LoginForm next={safeNextPath(next)} />;
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <main className="login">
      <h1>Imputación de horas</h1>
      <h2>Iniciar sesión</h2>
      <Suspense fallback={null}>
        <LoginFormWithNext {...props} />
      </Suspense>
    </main>
  );
}
