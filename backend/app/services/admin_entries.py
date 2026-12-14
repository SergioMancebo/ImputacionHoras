"""Imputaciones de todo el equipo para el admin, con filtros combinables.

Los mismos filtros sirven para la pantalla (paginada), la exportación (todo lo
filtrado) y las horas consumidas dentro del filtro. El estado de la semana se
calcula: una imputación cuya semana no tiene fila está en borrador.
"""

from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Literal

from sqlalchemy import Integer, Select, and_, case, cast, func, select
from sqlalchemy.orm import Session

from app.models import Project, Task, TimeEntry, User, WeeklySubmission, WeekStatus
from app.schemas.admin import AdminEntriesOut, AdminEntryOut
from app.services.errors import InvalidEntryError

EstadoFiltro = Literal["all", "draft", "submitted"]


@dataclass(frozen=True)
class EntryFilters:
    desde: date
    hasta: date
    user_id: int | None = None
    project_id: int | None = None
    task_id: int | None = None
    estado: EstadoFiltro = "all"

    def __post_init__(self) -> None:
        if self.desde > self.hasta:
            raise InvalidEntryError("La fecha «desde» es posterior a «hasta»")


# Lunes de la semana de cada imputación, en aritmética de fechas de Postgres.
_WEEK_START = TimeEntry.date - cast(func.extract("isodow", TimeEntry.date) - 1, Integer)
_ESTADO = case(
    (WeeklySubmission.estado == WeekStatus.SUBMITTED, WeekStatus.SUBMITTED.value),
    else_=WeekStatus.DRAFT.value,
)


def apply_filters(query: Select, f: EntryFilters) -> Select:
    """Añade a una consulta sobre `TimeEntry` el cruce con la semana y los filtros."""
    query = query.outerjoin(
        WeeklySubmission,
        and_(
            WeeklySubmission.user_id == TimeEntry.user_id,
            WeeklySubmission.week_start_date == _WEEK_START,
        ),
    ).where(TimeEntry.date >= f.desde, TimeEntry.date <= f.hasta)
    if f.user_id is not None:
        query = query.where(TimeEntry.user_id == f.user_id)
    if f.project_id is not None:
        query = query.where(TimeEntry.project_id == f.project_id)
    if f.task_id is not None:
        query = query.where(TimeEntry.task_id == f.task_id)
    if f.estado != "all":
        query = query.where(f.estado == _ESTADO)
    return query


def _rows_query(f: EntryFilters) -> Select:
    query = (
        select(TimeEntry, User, Project, Task, _ESTADO)
        .join(User, User.id == TimeEntry.user_id)
        .join(Project, Project.id == TimeEntry.project_id)
        .join(Task, Task.id == TimeEntry.task_id)
    )
    # Orden estable: fecha, usuario y registro.
    return apply_filters(query, f).order_by(
        TimeEntry.date, func.lower(User.nombre), User.id, TimeEntry.id
    )


def _out(entry: TimeEntry, user: User, project: Project, task: Task, estado: str):
    return AdminEntryOut(
        id=entry.id,
        date=entry.date,
        user_id=user.id,
        user_nombre=user.nombre,
        user_email=user.email,
        project_id=project.id,
        project_nombre=project.nombre,
        cliente_departamento=project.cliente_departamento,
        task_id=task.id,
        task_nombre=task.nombre,
        hours=entry.hours,
        description=entry.description,
        estado=estado,
    )


def search_entries(
    db: Session, f: EntryFilters, limit: int, offset: int
) -> AdminEntriesOut:
    count, total = db.execute(
        apply_filters(
            select(
                func.count(TimeEntry.id), func.coalesce(func.sum(TimeEntry.hours), 0)
            ),
            f,
        )
    ).one()
    rows = db.execute(_rows_query(f).limit(limit).offset(offset)).all()
    return AdminEntriesOut(
        desde=f.desde,
        hasta=f.hasta,
        count=count,
        total=Decimal(total),
        limit=limit,
        offset=offset,
        entries=[_out(*row) for row in rows],
    )


def all_entries(db: Session, f: EntryFilters) -> list[AdminEntryOut]:
    """Todo lo filtrado, sin paginar, para exportar."""
    return [_out(*row) for row in db.execute(_rows_query(f)).all()]
