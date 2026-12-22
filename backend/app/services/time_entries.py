"""Reglas de negocio de las imputaciones. Todas se comprueban aquí, en el backend.

- Horas enteras o en cuartos (0,25), de 0,25 a 24 (lo valida el esquema).
- Como mucho 24 h sumadas por usuario en un día natural.
- Se puede imputar en cualquier fecha, también futura.
- Puede haber varias imputaciones de la misma partida, usuario y día.
- Solo se edita o se borra una imputación en borrador. Que otras del mismo día
  o de la misma semana estén enviadas no afecta.
- Altas solo con proyecto, capítulo y partida activos. Un registro previo cuya
  partida (o capítulo, o proyecto) se desactivó después se puede editar o borrar,
  siempre que no se cambie a otra partida inactiva.
"""

from collections.abc import Iterable
from datetime import date
from decimal import Decimal

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.clock import week_days
from app.models import Chapter, EntryStatus, Partida, Project, TimeEntry, User
from app.schemas.time_entries import (
    DayTotal,
    EntryIn,
    EntryOut,
    EntryWriteOut,
    WeekOut,
)
from app.services.errors import (
    ConflictError,
    EntryError,
    InvalidEntryError,
    NotFoundError,
)

MAX_HOURS_PER_DAY = Decimal("24")
PARTIAL = "partial"

type Row = tuple[TimeEntry, Project, Chapter, Partida]

__all__ = ["ConflictError", "EntryError", "InvalidEntryError", "NotFoundError"]


def lock_user(db: Session, user_id: int) -> None:
    """Bloquea la fila del usuario hasta el commit: sus escrituras van de una en
    una, así dos peticiones a la vez no pueden pasarse juntas del tope diario."""
    db.execute(select(User.id).where(User.id == user_id).with_for_update())


def check_monday(monday: date) -> None:
    if monday.weekday() != 0:
        raise InvalidEntryError("La semana se indica con su lunes (AAAA-MM-DD)")


def group_status(statuses: Iterable[str]) -> str:
    """Estado de un grupo (una semana): enviado, en borrador o enviado en parte.
    Un grupo vacío está en borrador."""
    found = set(statuses)
    if found == {EntryStatus.SUBMITTED}:
        return EntryStatus.SUBMITTED.value
    return PARTIAL if EntryStatus.SUBMITTED in found else EntryStatus.DRAFT.value


def with_catalog(query: Select) -> Select:
    """Cruza una consulta sobre `TimeEntry` con su partida, capítulo y proyecto."""
    return (
        query.join(Project, Project.id == TimeEntry.project_id)
        .join(Partida, Partida.id == TimeEntry.partida_id)
        .join(Chapter, Chapter.id == Partida.chapter_id)
    )


def user_rows(db: Session, user_id: int, first: date, last: date) -> list[Row]:
    query = with_catalog(select(TimeEntry, Project, Chapter, Partida)).where(
        TimeEntry.user_id == user_id,
        TimeEntry.date >= first,
        TimeEntry.date <= last,
    )
    return [
        tuple(row) for row in db.execute(query.order_by(TimeEntry.date, TimeEntry.id))
    ]


def _get_partida(db: Session, partida_id: int) -> Partida:
    partida = db.get(Partida, partida_id)
    if partida is None:
        raise InvalidEntryError("La partida no existe")
    return partida


def _check_active(partida: Partida) -> None:
    if not partida.chapter.project.activo:
        raise ConflictError("El proyecto está desactivado")
    if not partida.chapter.activo:
        raise ConflictError("El capítulo está desactivado")
    if not partida.activo:
        raise ConflictError("La partida está desactivada")


def _check_draft(entry: TimeEntry) -> None:
    if entry.status == EntryStatus.SUBMITTED:
        raise ConflictError("La imputación está enviada: no se puede modificar")


def _day_total(
    db: Session, user_id: int, day: date, exclude_id: int | None = None
) -> Decimal:
    query = select(func.coalesce(func.sum(TimeEntry.hours), 0)).where(
        TimeEntry.user_id == user_id, TimeEntry.date == day
    )
    if exclude_id is not None:
        query = query.where(TimeEntry.id != exclude_id)
    return Decimal(db.scalar(query))


def _check_daily_cap(
    db: Session, user_id: int, day: date, hours: Decimal, exclude_id: int | None
) -> None:
    if _day_total(db, user_id, day, exclude_id) + hours > MAX_HOURS_PER_DAY:
        raise ConflictError("Con estas horas el día pasaría de 24 h")


def entry_out(row: Row) -> EntryOut:
    entry, project, chapter, partida = row
    return EntryOut(
        id=entry.id,
        date=entry.date,
        project_id=project.id,
        project_nombre=project.nombre,
        project_activo=project.activo,
        chapter_id=chapter.id,
        chapter_codigo=chapter.codigo,
        chapter_descripcion=chapter.descripcion,
        chapter_activo=chapter.activo,
        partida_id=partida.id,
        partida_codigo=partida.codigo,
        partida_descripcion=partida.descripcion,
        partida_activo=partida.activo,
        hours=entry.hours,
        description=entry.description,
        created_at=entry.created_at,
        status=entry.status,
        submitted_at=entry.submitted_at,
    )


def _write_out(db: Session, user: User, entry: TimeEntry) -> EntryWriteOut:
    db.refresh(entry)
    partida = db.get(Partida, entry.partida_id)
    chapter = partida.chapter
    total = _day_total(db, user.id, entry.date)
    return EntryWriteOut(
        entry=entry_out((entry, chapter.project, chapter, partida)),
        day_total=total,
        jornada_diaria=user.jornada_diaria,
        supera_jornada=total > user.jornada_diaria,
    )


def _get_own(db: Session, user: User, entry_id: int) -> TimeEntry:
    """Solo las imputaciones propias. Las de otros dan 404, no 403, para no
    revelar que existen."""
    entry = db.get(TimeEntry, entry_id, populate_existing=True)
    if entry is None or entry.user_id != user.id:
        raise NotFoundError("Imputación no encontrada")
    return entry


def create_entry(db: Session, user: User, data: EntryIn) -> EntryWriteOut:
    lock_user(db, user.id)
    partida = _get_partida(db, data.partida_id)
    _check_active(partida)
    _check_daily_cap(db, user.id, data.date, data.hours, exclude_id=None)
    entry = TimeEntry(
        user_id=user.id, project_id=partida.project_id, **data.model_dump()
    )
    db.add(entry)
    db.commit()
    return _write_out(db, user, entry)


def update_entry(
    db: Session, user: User, entry_id: int, data: EntryIn
) -> EntryWriteOut:
    lock_user(db, user.id)
    entry = _get_own(db, user, entry_id)
    _check_draft(entry)
    partida = _get_partida(db, data.partida_id)
    if partida.id != entry.partida_id:
        _check_active(partida)
    _check_daily_cap(db, user.id, data.date, data.hours, exclude_id=entry.id)
    for field, value in data.model_dump().items():
        setattr(entry, field, value)
    entry.project_id = partida.project_id
    db.commit()
    return _write_out(db, user, entry)


def delete_entry(db: Session, user: User, entry_id: int) -> None:
    lock_user(db, user.id)
    entry = _get_own(db, user, entry_id)
    _check_draft(entry)
    db.delete(entry)
    db.commit()


def get_week(db: Session, user: User, monday: date, today: date) -> WeekOut:
    check_monday(monday)
    days = week_days(monday)
    entries = [entry_out(row) for row in user_rows(db, user.id, days[0], days[-1])]
    totals = {d: Decimal("0.00") for d in days}
    for e in entries:
        totals[e.date] += e.hours
    return WeekOut(
        week_start=monday,
        hoy=today,
        estado=group_status(e.status for e in entries),
        jornada_diaria=user.jornada_diaria,
        days=[
            DayTotal(date=d, total=t, supera_jornada=t > user.jornada_diaria)
            for d, t in totals.items()
        ],
        total=sum(totals.values(), Decimal("0.00")),
        entries=entries,
    )
