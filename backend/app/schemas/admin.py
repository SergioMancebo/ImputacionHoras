from datetime import date, datetime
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
    chapter_id: int
    chapter_codigo: str
    chapter_descripcion: str
    partida_id: int
    partida_codigo: str
    partida_descripcion: str
    hours: Decimal
    description: str
    status: str
    submitted_at: datetime | None
    # Quién la envió; distinto del dueño si la envió un admin en su nombre.
    submitted_by_id: int | None
    submitted_by_nombre: str | None


class AdminEntriesOut(BaseModel):
    desde: date
    hasta: date
    # Totales de todo lo filtrado, no solo de la página.
    count: int
    total: Decimal
    limit: int
    offset: int
    entries: list[AdminEntryOut]


class UserHours(BaseModel):
    """Horas de un usuario dentro del filtro, por estado."""

    user_id: int
    user_nombre: str
    user_email: str
    enviadas: Decimal
    borrador: Decimal
    total: Decimal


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


class PartidaConsumption(Consumption):
    partida_id: int
    partida_codigo: str
    partida_descripcion: str
    partida_activo: bool


class ChapterConsumption(Consumption):
    chapter_id: int
    chapter_codigo: str
    chapter_descripcion: str
    chapter_activo: bool
    partidas: list[PartidaConsumption]


class ProjectConsumption(Consumption):
    project_id: int
    project_nombre: str
    cliente_departamento: str
    project_activo: bool
    chapters: list[ChapterConsumption]
