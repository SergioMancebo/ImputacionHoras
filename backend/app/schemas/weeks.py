from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel


class WeekStateOut(BaseModel):
    """Estado de una semana tras enviarla o devolverla a borrador."""

    user_id: int
    week_start: date
    estado: str
    submitted_at: datetime | None


class SubmittedWeekOut(BaseModel):
    """Una semana enviada, para la lista del admin."""

    user_id: int
    user_nombre: str
    user_email: str
    week_start: date
    submitted_at: datetime | None
    total: Decimal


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
