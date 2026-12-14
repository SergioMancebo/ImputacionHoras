"""Resúmenes de horas del usuario: semana (lunes a domingo) y mes natural.

El mes suma todas las imputaciones con fecha dentro del mes, estén en una semana
enviada o en borrador; una semana que cruza de mes reparte sus horas entre los
dos según la fecha de cada imputación.
"""

import calendar
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.clock import week_start
from app.models import Project, Task, TimeEntry, User, WeeklySubmission, WeekStatus
from app.schemas.weeks import (
    MonthSummaryOut,
    MonthWeek,
    ProjectHours,
    TaskHours,
    WeekSummaryOut,
)
from app.services.errors import InvalidEntryError
from app.services.time_entries import find_week
from app.services.weeks import check_monday

ZERO = Decimal("0.00")
Row = tuple[TimeEntry, Project, Task]


def _rows(db: Session, user_id: int, first: date, last: date) -> list[Row]:
    return list(
        db.execute(
            select(TimeEntry, Project, Task)
            .join(Task, Task.id == TimeEntry.task_id)
            .join(Project, Project.id == TimeEntry.project_id)
            .where(
                TimeEntry.user_id == user_id,
                TimeEntry.date >= first,
                TimeEntry.date <= last,
            )
        ).all()
    )


def by_project(rows: list[Row]) -> list[ProjectHours]:
    """Horas por proyecto y, dentro, por tarea; ordenado por nombre."""
    projects: dict[int, Project] = {}
    tasks: dict[int, dict[int, Task]] = defaultdict(dict)
    hours: dict[tuple[int, int], Decimal] = defaultdict(lambda: ZERO)
    for entry, project, task in rows:
        projects[project.id] = project
        tasks[project.id][task.id] = task
        hours[project.id, task.id] += entry.hours
    result = []
    for project in sorted(projects.values(), key=lambda p: (p.nombre.lower(), p.id)):
        items = [
            TaskHours(
                task_id=t.id,
                task_nombre=t.nombre,
                task_activo=t.activo,
                hours=hours[project.id, t.id],
            )
            for t in sorted(
                tasks[project.id].values(), key=lambda t: (t.nombre.lower(), t.id)
            )
        ]
        result.append(
            ProjectHours(
                project_id=project.id,
                project_nombre=project.nombre,
                project_activo=project.activo,
                hours=sum((i.hours for i in items), ZERO),
                tasks=items,
            )
        )
    return result


def _total(rows: list[Row]) -> Decimal:
    return sum((entry.hours for entry, _, _ in rows), ZERO)


def week_summary(db: Session, user: User, monday: date) -> WeekSummaryOut:
    check_monday(monday)
    sunday = monday + timedelta(days=6)
    rows = _rows(db, user.id, monday, sunday)
    week = find_week(db, user.id, monday)
    return WeekSummaryOut(
        week_start=monday,
        week_end=sunday,
        estado=week.estado if week else WeekStatus.DRAFT.value,
        submitted_at=week.submitted_at if week else None,
        jornada_diaria=user.jornada_diaria,
        objetivo=user.jornada_diaria * 5,
        total=_total(rows),
        projects=by_project(rows),
    )


def parse_month(value: str) -> tuple[date, date]:
    """ "AAAA-MM" → primer y último día del mes."""
    try:
        year, month = (int(part) for part in value.split("-"))
        first = date(year, month, 1)
    except ValueError as exc:
        raise InvalidEntryError("El mes se indica como AAAA-MM") from exc
    if len(value) != 7:
        raise InvalidEntryError("El mes se indica como AAAA-MM")
    return first, first.replace(day=calendar.monthrange(year, month)[1])


def month_summary(db: Session, user: User, month: str) -> MonthSummaryOut:
    first, last = parse_month(month)
    rows = _rows(db, user.id, first, last)
    mondays = sorted({week_start(first) + timedelta(weeks=i) for i in range(6)})
    mondays = [m for m in mondays if m <= last]
    submitted = set(
        db.scalars(
            select(WeeklySubmission.week_start_date).where(
                WeeklySubmission.user_id == user.id,
                WeeklySubmission.week_start_date.in_(mondays),
                WeeklySubmission.estado == WeekStatus.SUBMITTED,
            )
        )
    )
    per_week: dict[date, Decimal] = {m: ZERO for m in mondays}
    for entry, _, _ in rows:
        per_week[week_start(entry.date)] += entry.hours
    weeks = [
        MonthWeek(
            week_start=m,
            estado=WeekStatus.SUBMITTED if m in submitted else WeekStatus.DRAFT,
            hours=h,
        )
        for m, h in per_week.items()
    ]
    enviado = sum((w.hours for w in weeks if w.estado == WeekStatus.SUBMITTED), ZERO)
    total = _total(rows)
    return MonthSummaryOut(
        month=first.strftime("%Y-%m"),
        start=first,
        end=last,
        total=total,
        total_enviado=enviado,
        total_borrador=total - enviado,
        weeks=weeks,
        projects=by_project(rows),
    )
