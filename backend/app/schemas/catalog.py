from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints

from app.schemas.numbers import HorasEstimadas

Texto = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
Descripcion = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)
]
# Letras, cifras, punto y guion: "101", "00", "DEV-01", "3.2".
Codigo = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        to_upper=True,
        max_length=20,
        pattern=r"^[A-Za-z0-9]+([.\-][A-Za-z0-9]+)*$",
    ),
]

# extra="forbid": no se aceptan campos desconocidos, como chapter_id en una
# partida, así que una partida no se cambia de capítulo ni de proyecto.
_Estricto = ConfigDict(extra="forbid")


class PartidaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    chapter_id: int
    codigo: str
    descripcion: str
    # Vacío = sin estimación.
    horas_estimadas: Decimal | None
    activo: bool


class PartidaCreate(BaseModel):
    model_config = _Estricto

    codigo: Codigo
    descripcion: Descripcion
    horas_estimadas: HorasEstimadas | None = None


class PartidaUpdate(BaseModel):
    """Solo cambia lo que se envía; horas_estimadas en null la quita."""

    model_config = _Estricto

    codigo: Codigo | None = None
    descripcion: Descripcion | None = None
    horas_estimadas: HorasEstimadas | None = None
    activo: bool | None = None


class ChapterOut(BaseModel):
    id: int
    project_id: int
    codigo: str
    descripcion: str
    activo: bool
    horas_estimadas_total: Decimal
    partidas: list[PartidaOut]


class ChapterCreate(BaseModel):
    model_config = _Estricto

    codigo: Codigo
    descripcion: Descripcion


class ChapterUpdate(BaseModel):
    model_config = _Estricto

    codigo: Codigo | None = None
    descripcion: Descripcion | None = None
    activo: bool | None = None


class ProjectOut(BaseModel):
    id: int
    nombre: str
    cliente_departamento: str
    activo: bool
    # Calculados siempre a partir de las partidas; no se pueden editar.
    horas_estimadas_total: Decimal
    # Solo partidas activas de capítulos activos.
    horas_estimadas_activas: Decimal
    chapters: list[ChapterOut]


class ProjectCreate(BaseModel):
    model_config = _Estricto

    nombre: Texto
    cliente_departamento: Texto


class ProjectUpdate(BaseModel):
    model_config = _Estricto

    nombre: Texto | None = None
    cliente_departamento: Texto | None = None
    activo: bool | None = None


class CatalogPartida(BaseModel):
    id: int
    codigo: str
    descripcion: str


class CatalogChapter(BaseModel):
    id: int
    codigo: str
    descripcion: str
    partidas: list[CatalogPartida]


class CatalogProject(BaseModel):
    """Lo que se puede elegir al imputar: solo proyectos, capítulos y partidas
    activos, y solo si queda alguna partida que elegir."""

    id: int
    nombre: str
    cliente_departamento: str
    chapters: list[CatalogChapter]
