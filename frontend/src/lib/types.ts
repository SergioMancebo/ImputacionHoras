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

export type Task = {
  id: number;
  project_id: number;
  nombre: string;
  horas_estimadas: string;
  activo: boolean;
};

export type Project = {
  id: number;
  nombre: string;
  cliente_departamento: string;
  activo: boolean;
  /** Suma de las horas estimadas de todas sus tareas (calculada en el backend). */
  horas_estimadas_total: string;
  /** Suma solo de las tareas activas. */
  horas_estimadas_activas: string;
  tasks: Task[];
};

export type WeekStatus = "draft" | "submitted";

export type TimeEntry = {
  id: number;
  date: string;
  project_id: number;
  project_nombre: string;
  project_activo: boolean;
  task_id: number;
  task_nombre: string;
  task_activo: boolean;
  hours: string;
  description: string;
  created_at: string;
};

export type DayTotal = { date: string; total: string; supera_jornada: boolean };

export type Week = {
  week_start: string;
  /** Hoy en la zona horaria de la empresa, según el backend. */
  hoy: string;
  estado: WeekStatus;
  submitted_at: string | null;
  jornada_diaria: string;
  days: DayTotal[];
  total: string;
  entries: TimeEntry[];
};

export type CatalogProject = {
  id: number;
  nombre: string;
  cliente_departamento: string;
  tasks: { id: number; nombre: string }[];
};

/** Semana de un usuario en el panel del admin: enviada o pendiente de enviar. */
export type AdminWeek = {
  user_id: number;
  user_nombre: string;
  user_email: string;
  user_activo: boolean;
  week_start: string;
  estado: WeekStatus;
  submitted_at: string | null;
  submitted_by_id: number | null;
  submitted_by_nombre: string | null;
  total: string;
  /** Jornada diaria × 5. */
  objetivo: string;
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
  task_id: number;
  task_nombre: string;
  hours: string;
  description: string;
  estado: WeekStatus;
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

type Consumption = {
  estimadas: string;
  /** Histórico: todas las fechas y usuarios. */
  consumidas: string;
  /** Solo lo que entra en los filtros. */
  consumidas_filtro: string;
  restante: string;
  porcentaje: string | null;
};

export type TaskConsumption = Consumption & {
  task_id: number;
  task_nombre: string;
  task_activo: boolean;
};

export type ProjectConsumption = Consumption & {
  project_id: number;
  project_nombre: string;
  cliente_departamento: string;
  project_activo: boolean;
  tasks: TaskConsumption[];
};

export type TaskHours = {
  task_id: number;
  task_nombre: string;
  task_activo: boolean;
  hours: string;
};

export type ProjectHours = {
  project_id: number;
  project_nombre: string;
  project_activo: boolean;
  hours: string;
  tasks: TaskHours[];
};

export type WeekSummary = {
  week_start: string;
  week_end: string;
  estado: WeekStatus;
  submitted_at: string | null;
  jornada_diaria: string;
  /** Jornada diaria × 5. */
  objetivo: string;
  total: string;
  projects: ProjectHours[];
};

export type MonthSummary = {
  /** "AAAA-MM" */
  month: string;
  start: string;
  end: string;
  total: string;
  total_enviado: string;
  total_borrador: string;
  weeks: { week_start: string; estado: WeekStatus; hours: string }[];
  projects: ProjectHours[];
};
