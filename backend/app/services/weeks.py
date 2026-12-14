"""Envío de la semana por su dueño y devolución a borrador por el admin.

- Solo se envía la propia semana, nunca una futura (lunes posterior a hoy). La
  semana en curso sí se puede enviar aunque queden días por delante.
- Enviar una semana ya enviada, o devolver a borrador una que no lo está, es un
  conflicto (409).
- Enviar toma el mismo bloqueo de la fila del usuario que las escrituras de
  imputaciones: un alta no puede colarse a mitad del envío. Devolver a borrador
  bloquea la fila del usuario dueño de la semana.
- Devolver a borrador deja la fila en `draft` con `submitted_at` vacío.
"""

from datetime import UTC, date, datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import TimeEntry, User, WeeklySubmission, WeekStatus
from app.schemas.weeks import SubmittedWeekOut, WeekStateOut
from app.services.errors import ConflictError, InvalidEntryError, NotFoundError
from app.services.time_entries import find_week, lock_user


def check_monday(monday: date) -> None:
    if monday.weekday() != 0:
        raise InvalidEntryError("La semana se indica con su lunes (AAAA-MM-DD)")


def _state(week: WeeklySubmission) -> WeekStateOut:
    return WeekStateOut(
        user_id=week.user_id,
        week_start=week.week_start_date,
        estado=week.estado,
        submitted_at=week.submitted_at,
    )


def submit_week(db: Session, user: User, monday: date, today: date) -> WeekStateOut:
    check_monday(monday)
    if monday > today:
        raise InvalidEntryError("No se puede enviar una semana futura")
    lock_user(db, user.id)
    week = find_week(db, user.id, monday)
    if week is None:
        week = WeeklySubmission(user_id=user.id, week_start_date=monday)
        db.add(week)
    elif week.estado == WeekStatus.SUBMITTED:
        raise ConflictError("La semana ya está enviada")
    week.estado = WeekStatus.SUBMITTED
    week.submitted_at = datetime.now(UTC)
    db.commit()
    return _state(week)


def reopen_week(db: Session, user_id: int, monday: date) -> WeekStateOut:
    check_monday(monday)
    if db.get(User, user_id) is None:
        raise NotFoundError("Usuario no encontrado")
    lock_user(db, user_id)
    week = find_week(db, user_id, monday)
    if week is None or week.estado != WeekStatus.SUBMITTED:
        raise ConflictError("La semana no está enviada")
    week.estado = WeekStatus.DRAFT
    week.submitted_at = None
    db.commit()
    return _state(week)


def list_submitted(
    db: Session, user_id: int | None = None, monday: date | None = None
) -> list[SubmittedWeekOut]:
    """Semanas enviadas, de la más reciente a la más antigua, con sus horas."""
    total = (
        select(func.coalesce(func.sum(TimeEntry.hours), 0))
        .where(
            TimeEntry.user_id == WeeklySubmission.user_id,
            TimeEntry.date >= WeeklySubmission.week_start_date,
            TimeEntry.date < WeeklySubmission.week_start_date + 7,
        )
        .scalar_subquery()
    )
    query = (
        select(WeeklySubmission, User, total)
        .join(User, User.id == WeeklySubmission.user_id)
        .where(WeeklySubmission.estado == WeekStatus.SUBMITTED)
        .order_by(WeeklySubmission.week_start_date.desc(), User.nombre, User.id)
    )
    if user_id is not None:
        query = query.where(WeeklySubmission.user_id == user_id)
    if monday is not None:
        query = query.where(WeeklySubmission.week_start_date == monday)
    return [
        SubmittedWeekOut(
            user_id=user.id,
            user_nombre=user.nombre,
            user_email=user.email,
            week_start=week.week_start_date,
            submitted_at=week.submitted_at,
            total=hours,
        )
        for week, user, hours in db.execute(query).all()
    ]
