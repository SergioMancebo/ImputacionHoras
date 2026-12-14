"""Reglas de negocio de las imputaciones. Todas se comprueban aquí, en el backend.

- Horas en tramos de 0,25 h, de 0,25 a 24 (lo valida el esquema de entrada).
- Como mucho 24 h sumadas por usuario en un día natural.
- Nada en fechas futuras (según la zona horaria de la empresa).
- Nada se crea, edita ni borra en una semana enviada (`submitted`).
- Altas solo en proyecto + tarea activos y vinculados. Un registro previo cuyo
  proyecto o tarea se desactivó después se puede editar o borrar si la semana
  está abierta, siempre que no se cambie a otro par inactivo.
- Una edición puede mover el registro de día, pero solo dentro de su semana.
"""

from datetime import date
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.clock import week_days, week_start
from app.models import Project, Task, TimeEntry, User, WeeklySubmission, WeekStatus
from app.schemas.time_entries import (
    DayTotal,
    EntryIn,
    EntryOut,
    EntryWriteOut,
    WeekOut,
)

MAX_HOURS_PER_DAY = Decimal("24")


class EntryError(Exception):
    """Error de negocio con un mensaje para mostrar al usuario."""


class InvalidEntryError(EntryError):
    """Datos que no tienen sentido (422)."""


class ConflictError(EntryError):
    """La operación choca con el estado actual (409)."""


class NotFoundError(EntryError):
    pass


def _lock_user(db: Session, user_id: int) -> None:
    """Bloquea la fila del usuario hasta el commit: sus escrituras van de una en
    una, así dos peticiones a la vez no pueden pasarse juntas del tope diario."""
    db.execute(select(User.id).where(User.id == user_id).with_for_update())


def _week(db: Session, user_id: int, monday: date) -> WeeklySubmission | None:
    return db.scalar(
        select(WeeklySubmission).where(
            WeeklySubmission.user_id == user_id,
            WeeklySubmission.week_start_date == monday,
        )
    )


def _check_week_open(db: Session, user_id: int, day: date) -> None:
    week = _week(db, user_id, week_start(day))  # sin fila = borrador
    if week is not None and week.estado == WeekStatus.SUBMITTED:
        raise ConflictError("La semana está enviada: no se puede modificar")


def _check_not_future(day: date, today: date) -> None:
    if day > today:
        raise InvalidEntryError("No se pueden imputar horas en fechas futuras")


def _check_pair(db: Session, project_id: int, task_id: int) -> tuple[Project, Task]:
    """Proyecto y tarea existen y la tarea es de ese proyecto."""
    task = db.get(Task, task_id)
    if task is None or task.project_id != project_id:
        raise InvalidEntryError("La tarea no existe o no es de ese proyecto")
    return task.project, task


def _check_pair_active(project: Project, task: Task) -> None:
    if not project.activo:
        raise ConflictError("El proyecto está desactivado")
    if not task.activo:
        raise ConflictError("La tarea está desactivada")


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


def entry_out(entry: TimeEntry, project: Project, task: Task) -> EntryOut:
    return EntryOut(
        id=entry.id,
        date=entry.date,
        project_id=project.id,
        project_nombre=project.nombre,
        project_activo=project.activo,
        task_id=task.id,
        task_nombre=task.nombre,
        task_activo=task.activo,
        hours=entry.hours,
        description=entry.description,
        created_at=entry.created_at,
    )


def _write_out(db: Session, user: User, entry: TimeEntry) -> EntryWriteOut:
    db.refresh(entry)
    task = db.get(Task, entry.task_id)
    total = _day_total(db, user.id, entry.date)
    return EntryWriteOut(
        entry=entry_out(entry, task.project, task),
        day_total=total,
        jornada_diaria=user.jornada_diaria,
        supera_jornada=total > user.jornada_diaria,
    )


def _get_own(db: Session, user: User, entry_id: int) -> TimeEntry:
    """Solo las imputaciones propias. Las de otros dan 404, no 403, para no
    revelar que existen."""
    entry = db.get(TimeEntry, entry_id)
    if entry is None or entry.user_id != user.id:
        raise NotFoundError("Imputación no encontrada")
    return entry


def create_entry(db: Session, user: User, data: EntryIn, today: date) -> EntryWriteOut:
    _lock_user(db, user.id)
    _check_not_future(data.date, today)
    _check_week_open(db, user.id, data.date)
    project, task = _check_pair(db, data.project_id, data.task_id)
    _check_pair_active(project, task)
    _check_daily_cap(db, user.id, data.date, data.hours, exclude_id=None)
    entry = TimeEntry(user_id=user.id, **data.model_dump())
    db.add(entry)
    db.commit()
    return _write_out(db, user, entry)


def update_entry(
    db: Session, user: User, entry_id: int, data: EntryIn, today: date
) -> EntryWriteOut:
    _lock_user(db, user.id)
    entry = _get_own(db, user, entry_id)
    _check_week_open(db, user.id, entry.date)
    _check_not_future(data.date, today)
    if week_start(data.date) != week_start(entry.date):
        raise InvalidEntryError(
            "Solo se puede cambiar el día dentro de la misma semana"
        )
    project, task = _check_pair(db, data.project_id, data.task_id)
    if (data.project_id, data.task_id) != (entry.project_id, entry.task_id):
        _check_pair_active(project, task)
    _check_daily_cap(db, user.id, data.date, data.hours, exclude_id=entry.id)
    for field, value in data.model_dump().items():
        setattr(entry, field, value)
    db.commit()
    return _write_out(db, user, entry)


def delete_entry(db: Session, user: User, entry_id: int) -> None:
    _lock_user(db, user.id)
    entry = _get_own(db, user, entry_id)
    _check_week_open(db, user.id, entry.date)
    db.delete(entry)
    db.commit()


def get_week(db: Session, user: User, monday: date, today: date) -> WeekOut:
    if monday.weekday() != 0:
        raise InvalidEntryError("La semana se indica con su lunes (AAAA-MM-DD)")
    days = week_days(monday)
    rows = db.execute(
        select(TimeEntry, Project, Task)
        .join(Task, Task.id == TimeEntry.task_id)
        .join(Project, Project.id == TimeEntry.project_id)
        .where(
            TimeEntry.user_id == user.id,
            TimeEntry.date >= days[0],
            TimeEntry.date <= days[-1],
        )
        .order_by(TimeEntry.date, TimeEntry.id)
    ).all()
    entries = [entry_out(e, p, t) for e, p, t in rows]
    totals = {d: Decimal("0.00") for d in days}
    for e in entries:
        totals[e.date] += e.hours
    week = _week(db, user.id, monday)
    return WeekOut(
        week_start=monday,
        hoy=today,
        estado=week.estado if week else WeekStatus.DRAFT.value,
        submitted_at=week.submitted_at if week else None,
        jornada_diaria=user.jornada_diaria,
        days=[
            DayTotal(date=d, total=t, supera_jornada=t > user.jornada_diaria)
            for d, t in totals.items()
        ],
        total=sum(totals.values(), Decimal("0.00")),
        entries=entries,
    )
