from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel


class WeekStateOut(BaseModel):
    """Estado de una semana tras enviarla o devolverla a borrador."""

    user_id: int
    week_start: date
    estado: str
    submitted_at: datetime | None
    submitted_by_id: int | None


class AdminWeekOut(BaseModel):
    """Una semana de un usuario en la lista del admin: enviada o pendiente."""

    user_id: int
    user_nombre: str
    user_email: str
    user_activo: bool
    week_start: date
    estado: str
    submitted_at: datetime | None
    submitted_by_id: int | None
    submitted_by_nombre: str | None
    total: Decimal
    # Jornada semanal esperada: jornada diaria × 5.
    objetivo: Decimal


class TaskHours(BaseModel):
    task_id: int
    task_nombre: str
    task_activo: bool
    hours: Decimal


class ProjectHours(BaseModel):
    project_id: int
    project_nombre: str
    project_activo: bool
    hours: Decimal
    tasks: list[TaskHours]


class WeekSummaryOut(BaseModel):
    week_start: date
    week_end: date
    estado: str
    submitted_at: datetime | None
    jornada_diaria: Decimal
    # Objetivo semanal: jornada diaria × 5 días laborables.
    objetivo: Decimal
    total: Decimal
    projects: list[ProjectHours]


class MonthWeek(BaseModel):
    """Semana que toca el mes: su estado y las horas que caen dentro del mes."""

    week_start: date
    estado: str
    hours: Decimal


class MonthSummaryOut(BaseModel):
    month: str  # "AAAA-MM"
    start: date
    end: date
    total: Decimal
    total_enviado: Decimal
    total_borrador: Decimal
    weeks: list[MonthWeek]
    projects: list[ProjectHours]
