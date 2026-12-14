from datetime import date, datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

# Horas: Decimal en todo el camino. Tramos de 0,25 h, de 0,25 a 24.
Horas = Annotated[
    Decimal,
    Field(
        ge=Decimal("0.25"),
        le=Decimal("24"),
        multiple_of=Decimal("0.25"),
        max_digits=4,
        decimal_places=2,
        allow_inf_nan=False,
    ),
]
Descripcion = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]


class EntryIn(BaseModel):
    """Alta (POST) y edición completa (PUT) de una imputación."""

    model_config = ConfigDict(extra="forbid")

    date: date
    project_id: int
    task_id: int
    hours: Horas
    description: Descripcion = ""


class EntryOut(BaseModel):
    id: int
    date: date
    project_id: int
    project_nombre: str
    project_activo: bool
    task_id: int
    task_nombre: str
    task_activo: bool
    hours: Decimal
    description: str
    created_at: datetime


class EntryWriteOut(BaseModel):
    """Resultado de guardar: la imputación y cómo queda ese día."""

    entry: EntryOut
    day_total: Decimal
    jornada_diaria: Decimal
    # Aviso no bloqueante: el día supera la jornada del usuario.
    supera_jornada: bool


class DayTotal(BaseModel):
    date: date
    total: Decimal
    supera_jornada: bool


class WeekOut(BaseModel):
    week_start: date
    # "Hoy" en la zona de la empresa, para que la interfaz bloquee días futuros.
    hoy: date
    estado: str
    submitted_at: datetime | None
    jornada_diaria: Decimal
    days: list[DayTotal]
    total: Decimal
    entries: list[EntryOut]
