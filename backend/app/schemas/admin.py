from datetime import date
from decimal import Decimal

from pydantic import BaseModel


class AdminEntryOut(BaseModel):
    id: int
    date: date
    user_id: int
    user_nombre: str
    user_email: str
    project_id: int
    project_nombre: str
    cliente_departamento: str
    task_id: int
    task_nombre: str
    hours: Decimal
    description: str
    # Estado de la semana de la imputación (sin fila = borrador).
    estado: str


class AdminEntriesOut(BaseModel):
    desde: date
    hasta: date
    # Totales de todo lo filtrado, no solo de la página.
    count: int
    total: Decimal
    limit: int
    offset: int
    entries: list[AdminEntryOut]


class Consumption(BaseModel):
    estimadas: Decimal
    # Histórico: todas las fechas y todos los usuarios.
    consumidas: Decimal
    # Lo que entra en los filtros de la pantalla.
    consumidas_filtro: Decimal
    # Estimadas − consumidas (negativo = se ha pasado).
    restante: Decimal
    # Consumidas / estimadas en %, o vacío si no hay estimación.
    porcentaje: Decimal | None


class TaskConsumption(Consumption):
    task_id: int
    task_nombre: str
    task_activo: bool


class ProjectConsumption(Consumption):
    project_id: int
    project_nombre: str
    cliente_departamento: str
    project_activo: bool
    tasks: list[TaskConsumption]
