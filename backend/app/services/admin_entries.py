"""Imputaciones de todo el equipo para el admin, con filtros combinables.

Los mismos filtros sirven para las pantallas (paginadas), la exportación (todo lo
filtrado), las horas por usuario y las consumidas dentro del filtro.
"""

from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Literal

from sqlalchemy import Select, and_, case, func, select
from sqlalchemy.orm import Session, aliased

from app.models import Chapter, EntryStatus, Partida, Project, TimeEntry, User
from app.schemas.admin import AdminEntriesOut, AdminEntryOut, UserHours
from app.services.errors import InvalidEntryError
from app.services.time_entries import with_catalog

EstadoFiltro = Literal["all", "draft", "submitted"]


@dataclass(frozen=True)
class EntryFilters:
    desde: date
    hasta: date
    user_id: int | None = None
    project_id: int | None = None
    chapter_id: int | None = None
    partida_id: int | None = None
    estado: EstadoFiltro = "all"

    def __post_init__(self) -> None:
        if self.desde > self.hasta:
            raise InvalidEntryError("La fecha «desde» es posterior a «hasta»")


def filter_conditions(f: EntryFilters) -> list:
    """Condiciones sobre `TimeEntry` que corresponden a los filtros."""
    conditions = [TimeEntry.date >= f.desde, TimeEntry.date <= f.hasta]
    if f.user_id is not None:
        conditions.append(TimeEntry.user_id == f.user_id)
    if f.project_id is not None:
        conditions.append(TimeEntry.project_id == f.project_id)
    if f.chapter_id is not None:
        in_chapter = select(Partida.id).where(Partida.chapter_id == f.chapter_id)
        conditions.append(TimeEntry.partida_id.in_(in_chapter))
    if f.partida_id is not None:
        conditions.append(TimeEntry.partida_id == f.partida_id)
    if f.estado != "all":
        conditions.append(TimeEntry.status == f.estado)
    return conditions


def _rows_query(f: EntryFilters) -> Select:
    sender = aliased(User)
    query = (
        with_catalog(select(TimeEntry, User, Project, Chapter, Partida, sender.nombre))
        .join(User, User.id == TimeEntry.user_id)
        .outerjoin(sender, sender.id == TimeEntry.submitted_by_id)
    )
    # Orden estable: fecha, usuario y registro.
    return query.where(*filter_conditions(f)).order_by(
        TimeEntry.date, func.lower(User.nombre), User.id, TimeEntry.id
    )


def _out(
    entry: TimeEntry,
    user: User,
    project: Project,
    chapter: Chapter,
    partida: Partida,
    sender: str | None,
) -> AdminEntryOut:
    return AdminEntryOut(
        id=entry.id,
        date=entry.date,
        user_id=user.id,
        user_nombre=user.nombre,
        user_email=user.email,
        project_id=project.id,
        project_nombre=project.nombre,
        cliente_departamento=project.cliente_departamento,
        chapter_id=chapter.id,
        chapter_codigo=chapter.codigo,
        chapter_descripcion=chapter.descripcion,
        partida_id=partida.id,
        partida_codigo=partida.codigo,
        partida_descripcion=partida.descripcion,
        hours=entry.hours,
        description=entry.description,
        status=entry.status,
        submitted_at=entry.submitted_at,
        submitted_by_id=entry.submitted_by_id,
        submitted_by_nombre=sender,
    )


def search_entries(
    db: Session, f: EntryFilters, limit: int, offset: int
) -> AdminEntriesOut:
    count, total = db.execute(
        select(
            func.count(TimeEntry.id), func.coalesce(func.sum(TimeEntry.hours), 0)
        ).where(*filter_conditions(f))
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


def hours_by_user(db: Session, f: EntryFilters) -> list[UserHours]:
    """Horas enviadas y en borrador de cada usuario dentro del filtro. Incluye a
    los usuarios activos sin horas, para ver quién no ha imputado."""

    def total_of(status: EntryStatus):
        hours = case((TimeEntry.status == status, TimeEntry.hours), else_=0)
        return func.coalesce(func.sum(hours), 0)

    query = (
        select(User, total_of(EntryStatus.SUBMITTED), total_of(EntryStatus.DRAFT))
        .outerjoin(TimeEntry, and_(TimeEntry.user_id == User.id, *filter_conditions(f)))
        .group_by(User.id)
        .having(User.activo | (func.count(TimeEntry.id) > 0))
        .order_by(func.lower(User.nombre), User.id)
    )
    if f.user_id is not None:
        query = query.where(User.id == f.user_id)
    return [
        UserHours(
            user_id=user.id,
            user_nombre=user.nombre,
            user_email=user.email,
            enviadas=Decimal(enviadas),
            borrador=Decimal(borrador),
            total=Decimal(enviadas) + Decimal(borrador),
        )
        for user, enviadas, borrador in db.execute(query)
    ]
