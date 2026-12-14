import { Suspense } from "react";

import { AuthedPage, PageLoading } from "@/components/authed-page";

export default function HomePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <AuthedPage>
        {(user) => (
          <>
            <h1>Hola, {user.nombre}</h1>
            <p>
              Tu jornada es de <strong>{Number(user.jornada_diaria)} h</strong> al día.
              Aquí verás tu semana de imputaciones.
            </p>
          </>
        )}
      </AuthedPage>
    </Suspense>
  );
}
