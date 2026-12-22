import { Suspense } from "react";

import { AuthedPage, PageLoading } from "@/components/authed-page";
import { WeekView } from "@/components/week/week-view";

async function Home({ searchParams }: PageProps<"/">) {
  const { semana } = await searchParams;
  return <AuthedPage>{() => <WeekView semana={semana} />}</AuthedPage>;
}

export default function HomePage(props: PageProps<"/">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Home {...props} />
    </Suspense>
  );
}
