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
