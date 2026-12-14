import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { apiQuery, readEntryFilters } from "@/lib/entry-filters";
import { SESSION_COOKIE } from "@/lib/session";
import { todayIn } from "@/lib/week";

const API_URL = process.env.API_URL ?? "http://localhost:8000";
const TIMEZONE = process.env.APP_TIMEZONE || "Europe/Madrid";

/**
 * Descarga CSV o XLSX con los filtros de la pantalla. El navegador pide aquí y
 * Next reenvía la petición al backend con el token de la cookie HttpOnly.
 */
export async function GET(request: NextRequest) {
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const formato = params.formato === "xlsx" ? "xlsx" : "csv";
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return NextResponse.redirect(new URL("/login", request.url));

  const query = apiQuery(readEntryFilters(params, todayIn(TIMEZONE)));
  let response: Response;
  try {
    response = await fetch(`${API_URL}/admin/entries/export.${formato}?${query}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
  } catch {
    return new NextResponse("No se puede conectar con el servidor", { status: 503 });
  }
  if (response.status === 401) return NextResponse.redirect(new URL("/login", request.url));
  if (response.status === 403) return NextResponse.redirect(new URL("/", request.url));
  if (!response.ok) {
    return new NextResponse("No se ha podido generar el fichero", { status: response.status });
  }
  return new NextResponse(response.body, {
    headers: {
      "Content-Type": response.headers.get("content-type") ?? "application/octet-stream",
      "Content-Disposition": response.headers.get("content-disposition") ?? "attachment",
      "Cache-Control": "no-store",
    },
  });
}
