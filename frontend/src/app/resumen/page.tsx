import { Suspense } from "react";

import { AuthedPage, PageLoading } from "@/components/authed-page";
import { MonthSummarySection } from "@/components/summary/month-summary-section";
import { WeekSummarySection } from "@/components/summary/week-summary-section";
import { monthFromParam } from "@/lib/month";
import { todayIn, weekFromParam } from "@/lib/week";

const TIMEZONE = process.env.APP_TIMEZONE || "Europe/Madrid";

/** Va dentro de la sesión (ya dinámica), así "hoy" se calcula en cada petición. */
function Summaries({ semana, mes }: { semana: unknown; mes: unknown }) {
  const today = todayIn(TIMEZONE);
  const monday = weekFromParam(semana, today);
  const month = monthFromParam(mes, today);
  return (
    <div className="summaries">
      <WeekSummarySection monday={monday} mes={month} />
      <MonthSummarySection mes={month} semana={monday} />
    </div>
  );
}

async function SummariesPage({ searchParams }: PageProps<"/resumen">) {
  const { semana, mes } = await searchParams;
  return (
    <AuthedPage>
      {() => (
        <>
          <h1>Resumen de horas</h1>
          <Summaries semana={semana} mes={mes} />
        </>
      )}
    </AuthedPage>
  );
}

export default function Page(props: PageProps<"/resumen">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <SummariesPage {...props} />
    </Suspense>
  );
}
