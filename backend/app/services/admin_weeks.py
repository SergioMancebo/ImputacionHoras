"""Semanas de todo el equipo para el admin: enviadas y pendientes de enviar.

Una semana en borrador puede no tener fila en `weekly_submissions`, así que las
pendientes se generan: usuarios × lunes del rango, menos las enviadas.

- El rango va por semanas, sin semanas futuras. Por defecto, las últimas 8
  hasta la actual; como mucho 53.
- Pendientes: solo usuarios activos, salvo que se filtre por un usuario
  concreto. No hay fecha de alta en el modelo, así que cuentan todas las
  semanas del rango.
"""

from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal
from typing import Literal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.clock import week_start
from app.models import TimeEntry, User, WeeklySubmission, WeekStatus
from app.schemas.weeks import AdminWeekOut
from app.services.errors import InvalidEntryError

DEFAULT_WEEKS = 8
MAX_WEEKS = 53
ZERO = Decimal("0.00")
EstadoFiltro = Literal["all", "draft", "submitted"]


@dataclass(frozen=True)
class WeekFilters:
    estado: EstadoFiltro = "all"
    user_id: int | None = None
    desde: date | None = None
    hasta: date | None = None


def week_range(desde: date | None, hasta: date | None, today: date) -> list[date]:
    """Lunes del rango pedido, sin semanas futuras."""
    if desde and hasta and desde > hasta:
        raise InvalidEntryError("La fecha «desde» es posterior a «hasta»")
    current = week_start(today)
    last = min(week_start(hasta), current) if hasta else current
    first = week_start(desde) if desde else last - timedelta(weeks=DEFAULT_WEEKS - 1)
    if first > last:
        return []
    count = (last - first).days // 7 + 1
    if count > MAX_WEEKS:
        raise InvalidEntryError(f"El rango no puede pasar de {MAX_WEEKS} semanas")
    return [first + timedelta(weeks=i) for i in range(count)]


def _totals(
    db: Session, mondays: list[date], user_id: int | None
) -> dict[tuple[int, date], Decimal]:
    query = (
        select(TimeEntry.user_id, TimeEntry.date, func.sum(TimeEntry.hours))
        .where(
            TimeEntry.date >= mondays[0],
            TimeEntry.date <= mondays[-1] + timedelta(days=6),
        )
        .group_by(TimeEntry.user_id, TimeEntry.date)
    )
    if user_id is not None:
        query = query.where(TimeEntry.user_id == user_id)
    totals: dict[tuple[int, date], Decimal] = defaultdict(lambda: ZERO)
    for uid, day, hours in db.execute(query):
        totals[uid, week_start(day)] += hours
    return totals


def list_weeks(db: Session, filters: WeekFilters, today: date) -> list[AdminWeekOut]:
    mondays = week_range(filters.desde, filters.hasta, today)
    if not mondays:
        return []
    users = {u.id: u for u in db.scalars(select(User))}
    query = select(WeeklySubmission).where(
        WeeklySubmission.estado == WeekStatus.SUBMITTED,
        WeeklySubmission.week_start_date.in_(mondays),
    )
    if filters.user_id is not None:
        query = query.where(WeeklySubmission.user_id == filters.user_id)
    submitted = {(w.user_id, w.week_start_date): w for w in db.scalars(query)}
    totals = _totals(db, mondays, filters.user_id)

    def row(user: User, monday: date, week: WeeklySubmission | None) -> AdminWeekOut:
        by = users.get(week.submitted_by_id) if week and week.submitted_by_id else None
        return AdminWeekOut(
            user_id=user.id,
            user_nombre=user.nombre,
            user_email=user.email,
            user_activo=user.activo,
            week_start=monday,
            estado=WeekStatus.SUBMITTED if week else WeekStatus.DRAFT,
            submitted_at=week.submitted_at if week else None,
            submitted_by_id=week.submitted_by_id if week else None,
            submitted_by_nombre=by.nombre if by else None,
            total=totals[user.id, monday],
            objetivo=user.jornada_diaria * 5,
        )

    rows: list[AdminWeekOut] = []
    if filters.estado in ("all", "submitted"):
        rows += [row(users[uid], m, w) for (uid, m), w in submitted.items()]
    if filters.estado in ("all", "draft"):
        if filters.user_id is not None:
            candidates = [users[filters.user_id]] if filters.user_id in users else []
        else:
            candidates = [u for u in users.values() if u.activo]
        rows += [
            row(user, monday, None)
            for user in candidates
            for monday in mondays
            if (user.id, monday) not in submitted
        ]
    rows.sort(
        key=lambda r: (-r.week_start.toordinal(), r.user_nombre.lower(), r.user_id)
    )
    return rows
