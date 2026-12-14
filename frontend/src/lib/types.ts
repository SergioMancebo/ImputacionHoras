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
