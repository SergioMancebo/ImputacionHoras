from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Texto = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
# NUMERIC(6,2): de 0 a 9999.99 h, con dos decimales como mucho.
HorasEstimadas = Annotated[
    Decimal, Field(ge=0, max_digits=6, decimal_places=2, allow_inf_nan=False)
]

# extra="forbid": no se aceptan campos desconocidos, como project_id en una
# tarea, así que una tarea nunca puede pasarse a otro proyecto.
_Estricto = ConfigDict(extra="forbid")


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    nombre: str
    horas_estimadas: Decimal
    activo: bool


class TaskCreate(BaseModel):
    model_config = _Estricto

    nombre: Texto
    horas_estimadas: HorasEstimadas = Decimal("0")


class TaskUpdate(BaseModel):
    model_config = _Estricto

    nombre: Texto | None = None
    horas_estimadas: HorasEstimadas | None = None
    activo: bool | None = None


class ProjectOut(BaseModel):
    id: int
    nombre: str
    cliente_departamento: str
    activo: bool
    # Calculados siempre a partir de las tareas; no se pueden editar.
    horas_estimadas_total: Decimal
    horas_estimadas_activas: Decimal
    tasks: list[TaskOut]


class ProjectCreate(BaseModel):
    model_config = _Estricto

    nombre: Texto
    cliente_departamento: Texto


class ProjectUpdate(BaseModel):
    model_config = _Estricto

    nombre: Texto | None = None
    cliente_departamento: Texto | None = None
    activo: bool | None = None


class CatalogTask(BaseModel):
    id: int
    nombre: str


class CatalogProject(BaseModel):
    """Lo que se puede elegir al imputar: solo proyectos y tareas activos."""

    id: int
    nombre: str
    cliente_departamento: str
    tasks: list[CatalogTask]
