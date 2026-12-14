"""Envío de la semana (por su dueño o por un admin en su nombre) y devolución a
borrador por el admin.

- Nunca se envía una semana futura (lunes posterior a hoy). La semana en curso
  sí se puede enviar aunque queden días por delante.
- Se guarda quién la envió (`submitted_by_id`): el dueño o el admin. El admin
  puede cerrar también semanas de usuarios desactivados.
- Enviar una semana ya enviada, o devolver a borrador una que no lo está, es un
  conflicto (409).
- Enviar toma el mismo bloqueo de la fila del usuario que las escrituras de
  imputaciones: un alta no puede colarse a mitad del envío. Devolver a borrador
  bloquea la fila del usuario dueño de la semana. El envío del admin también
  bloquea la fila del dueño, no la suya.
- Devolver a borrador deja la fila en `draft` con `submitted_at` y
  `submitted_by_id` vacíos.
"""

from datetime import UTC, date, datetime

from sqlalchemy.orm import Session

from app.models import User, WeeklySubmission, WeekStatus
from app.schemas.weeks import WeekStateOut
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
        submitted_by_id=week.submitted_by_id,
    )


def submit_week(
    db: Session, user: User, monday: date, today: date, by: User | None = None
) -> WeekStateOut:
    """Envía la semana de `user`; `by` es quien la envía (por defecto, él mismo)."""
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
    week.submitted_by_id = (by or user).id
    db.commit()
    return _state(week)


def submit_week_for(
    db: Session, admin: User, user_id: int, monday: date, today: date
) -> WeekStateOut:
    """El admin envía la semana de otro usuario (o la suya) en su nombre."""
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("Usuario no encontrado")
    return submit_week(db, user, monday, today, by=admin)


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
    week.submitted_by_id = None
    db.commit()
    return _state(week)
