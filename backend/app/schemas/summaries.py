from datetime import date
from decimal import Decimal

from pydantic import BaseModel


class Hours(BaseModel):
    """Horas y su estado: el total es lo enviado más lo que está en borrador."""

    hours: Decimal
    enviadas: Decimal
    borrador: Decimal


class PartidaHours(Hours):
    partida_id: int
    partida_codigo: str
    partida_descripcion: str
    partida_activo: bool


class ChapterHours(Hours):
    chapter_id: int
    chapter_codigo: str
    chapter_descripcion: str
    chapter_activo: bool
    partidas: list[PartidaHours]


class ProjectHours(Hours):
    project_id: int
    project_nombre: str
    project_activo: bool
    chapters: list[ChapterHours]


class WeekSummaryOut(BaseModel):
    week_start: date
    week_end: date
    # "draft", "partial" (enviada en parte) o "submitted".
    estado: str
    jornada_diaria: Decimal
    # Objetivo semanal: jornada diaria × 5 días laborables.
    objetivo: Decimal
    total: Decimal
    total_enviado: Decimal
    total_borrador: Decimal
    projects: list[ProjectHours]


class MonthWeek(BaseModel):
    """Semana que toca el mes: estado y horas de lo que cae dentro del mes."""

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
