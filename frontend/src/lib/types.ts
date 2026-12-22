export type Role = "admin" | "employee";

export type User = {
  id: number;
  nombre: string;
  email: string;
  rol: Role;
  /** Decimal serializado por el backend, p. ej. "8.00". */
  jornada_diaria: string;
  activo: boolean;
};

/** Estado que devuelven las Server Actions de los formularios. */
export type FormState = { error?: string; ok?: string };

export type LoginState = FormState & { email?: string };

export type Partida = {
  id: number;
  chapter_id: number;
  codigo: string;
  descripcion: string;
  /** null = sin estimación. */
  horas_estimadas: string | null;
  activo: boolean;
};

export type Chapter = {
  id: number;
  project_id: number;
  codigo: string;
  descripcion: string;
  activo: boolean;
  horas_estimadas_total: string;
  partidas: Partida[];
};

export type Project = {
  id: number;
  nombre: string;
  cliente_departamento: string;
  activo: boolean;
  /** Suma de las horas estimadas de todas sus partidas (calculada en el backend). */
  horas_estimadas_total: string;
  /** Suma solo de las partidas activas de capítulos activos. */
  horas_estimadas_activas: string;
  chapters: Chapter[];
};

/** Estado de envío de una imputación. */
export type EntryStatus = "draft" | "submitted";

/** Estado de una semana según sus imputaciones; "partial" = enviada en parte. */
export type WeekState = EntryStatus | "partial";

/** Una partida con todo su camino en el catálogo. */
export type PartidaRef = {
  project_id: number;
  project_nombre: string;
  project_activo: boolean;
  chapter_id: number;
  chapter_codigo: string;
  chapter_descripcion: string;
  chapter_activo: boolean;
  partida_id: number;
  partida_codigo: string;
  partida_descripcion: string;
  partida_activo: boolean;
};

export type TimeEntry = PartidaRef & {
  id: number;
  date: string;
  hours: string;
  description: string;
  created_at: string;
  status: EntryStatus;
  submitted_at: string | null;
};

export type DayTotal = { date: string; total: string; supera_jornada: boolean };

export type Week = {
  week_start: string;
  /** Hoy en la zona horaria de la empresa, según el backend. */
  hoy: string;
  estado: WeekState;
  jornada_diaria: string;
  days: DayTotal[];
  total: string;
  entries: TimeEntry[];
};

/** Lo que se envía al guardar una imputación. */
export type EntryInput = {
  date: string;
  partida_id: number;
  hours: string;
  description: string;
};

/** Resultado de enviar o devolver a borrador. */
export type StatusChange = {
  ids: number[];
  status: EntryStatus;
  submitted_at: string | null;
  hours: string;
};

export type CatalogProject = {
  id: number;
  nombre: string;
  cliente_departamento: string;
  chapters: {
    id: number;
    codigo: string;
    descripcion: string;
    partidas: { id: number; codigo: string; descripcion: string }[];
  }[];
};

export type AdminEntry = {
  id: number;
  date: string;
  user_id: number;
  user_nombre: string;
  user_email: string;
  project_id: number;
  project_nombre: string;
  cliente_departamento: string;
  chapter_id: number;
  chapter_codigo: string;
  chapter_descripcion: string;
  partida_id: number;
  partida_codigo: string;
  partida_descripcion: string;
  hours: string;
  description: string;
  status: EntryStatus;
  submitted_at: string | null;
  submitted_by_id: number | null;
  submitted_by_nombre: string | null;
};

export type AdminEntries = {
  desde: string;
  hasta: string;
  /** Totales de todo lo filtrado, no solo de la página. */
  count: number;
  total: string;
  limit: number;
  offset: number;
  entries: AdminEntry[];
};

/** Horas de un usuario dentro del filtro, por estado. */
export type UserHours = {
  user_id: number;
  user_nombre: string;
  user_email: string;
  enviadas: string;
  borrador: string;
  total: string;
};

export type Consumption = {
  estimadas: string;
  /** Histórico: todas las fechas y usuarios. */
  consumidas: string;
  /** Solo lo que entra en los filtros. */
  consumidas_filtro: string;
  restante: string;
  porcentaje: string | null;
};

export type PartidaConsumption = Consumption & {
  partida_id: number;
  partida_codigo: string;
  partida_descripcion: string;
  partida_activo: boolean;
};

export type ChapterConsumption = Consumption & {
  chapter_id: number;
  chapter_codigo: string;
  chapter_descripcion: string;
  chapter_activo: boolean;
  partidas: PartidaConsumption[];
};

export type ProjectConsumption = Consumption & {
  project_id: number;
  project_nombre: string;
  cliente_departamento: string;
  project_activo: boolean;
  chapters: ChapterConsumption[];
};

/** Horas de un resumen: total = enviadas + borrador. */
export type SummaryHours = { hours: string; enviadas: string; borrador: string };

export type ProjectHours = SummaryHours & {
  project_id: number;
  project_nombre: string;
  project_activo: boolean;
  chapters: (SummaryHours & {
    chapter_id: number;
    chapter_codigo: string;
    chapter_descripcion: string;
    chapter_activo: boolean;
    partidas: (SummaryHours & {
      partida_id: number;
      partida_codigo: string;
      partida_descripcion: string;
      partida_activo: boolean;
    })[];
  })[];
};

type SummaryTotals = { total: string; total_enviado: string; total_borrador: string };

export type WeekSummary = SummaryTotals & {
  week_start: string;
  week_end: string;
  estado: WeekState;
  jornada_diaria: string;
  /** Jornada diaria × 5. */
  objetivo: string;
  projects: ProjectHours[];
};

export type MonthSummary = SummaryTotals & {
  /** "AAAA-MM" */
  month: string;
  start: string;
  end: string;
  weeks: { week_start: string; estado: WeekState; hours: string }[];
  projects: ProjectHours[];
};

/** Lo que devuelve una acción de la matriz: los datos o el motivo del fallo. */
export type ActionResult<T> = { data: T; error?: undefined } | { data?: undefined; error: string };
