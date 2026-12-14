import { Suspense } from "react";

import { AuthedPage, PageLoading } from "@/components/authed-page";
import { WeekView } from "@/components/week/week-view";
import { formatHours } from "@/lib/format";

async function Home({ searchParams }: PageProps<"/">) {
  const { semana } = await searchParams;
  return (
    <AuthedPage>
      {(user) => (
        <>
          <h1>Hola, {user.nombre}</h1>
          <p className="muted">
            Tu jornada es de {formatHours(user.jornada_diaria)} al día.
          </p>
          <WeekView semana={semana} />
        </>
      )}
    </AuthedPage>
  );
}

export default function HomePage(props: PageProps<"/">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Home {...props} />
    </Suspense>
  );
}
