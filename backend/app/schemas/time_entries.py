from datetime import date, datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.schemas.numbers import Horas

Descripcion = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]


class EntryIn(BaseModel):
    """Alta (POST) y edición completa (PUT) de una imputación. El proyecto y el
    capítulo no se envían: son los de la partida."""

    model_config = ConfigDict(extra="forbid")

    date: date
    partida_id: int
    hours: Horas
    description: Descripcion = ""


class EntryIds(BaseModel):
    """Imputaciones concretas que se envían o se devuelven a borrador."""

    model_config = ConfigDict(extra="forbid")

    ids: Annotated[list[int], Field(min_length=1, max_length=1000)]


class PartidaRef(BaseModel):
    """La partida de una imputación con todo su camino en el catálogo."""

    project_id: int
    project_nombre: str
    project_activo: bool
    chapter_id: int
    chapter_codigo: str
    chapter_descripcion: str
    chapter_activo: bool
    partida_id: int
    partida_codigo: str
    partida_descripcion: str
    partida_activo: bool


class EntryOut(PartidaRef):
    id: int
    date: date
    hours: Decimal
    description: str
    created_at: datetime
    status: str
    submitted_at: datetime | None


class EntryWriteOut(BaseModel):
    """Resultado de guardar: la imputación y cómo queda ese día."""

    entry: EntryOut
    day_total: Decimal
    jornada_diaria: Decimal
    # Aviso no bloqueante: el día supera la jornada del usuario.
    supera_jornada: bool


class StatusChangeOut(BaseModel):
    """Imputaciones que han cambiado de estado y cuántas horas suman."""

    ids: list[int]
    status: str
    submitted_at: datetime | None
    hours: Decimal


class DayTotal(BaseModel):
    date: date
    total: Decimal
    supera_jornada: bool


class WeekOut(BaseModel):
    week_start: date
    # "Hoy" en la zona de la empresa, para resaltarlo en la interfaz.
    hoy: date
    # "draft", "partial" (enviada en parte) o "submitted", según sus imputaciones.
    estado: str
    jornada_diaria: Decimal
    days: list[DayTotal]
    total: Decimal
    entries: list[EntryOut]
