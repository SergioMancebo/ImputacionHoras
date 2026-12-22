"""Resúmenes de horas del usuario: semana (lunes a domingo) y mes natural.

Las horas se suman por proyecto, capítulo y partida, separando lo enviado de lo
que sigue en borrador. El mes suma todas las imputaciones con fecha dentro del
mes; una semana que cruza de mes reparte sus horas según la fecha de cada una.
"""

import calendar
from collections import defaultdict
from collections.abc import Iterable
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy.orm import Session

from app.clock import week_start
from app.models import EntryStatus, TimeEntry, User
from app.schemas.summaries import (
    ChapterHours,
    MonthSummaryOut,
    MonthWeek,
    PartidaHours,
    ProjectHours,
    WeekSummaryOut,
)
from app.services.codes import code_key
from app.services.errors import InvalidEntryError
from app.services.time_entries import Row, check_monday, group_status, user_rows

ZERO = Decimal("0.00")


def _figures(entries: Iterable[TimeEntry]) -> dict[str, Decimal]:
    enviadas = borrador = ZERO
    for entry in entries:
        if entry.status == EntryStatus.SUBMITTED:
            enviadas += entry.hours
        else:
            borrador += entry.hours
    return {"hours": enviadas + borrador, "enviadas": enviadas, "borrador": borrador}


def _group(rows: list[Row], column: int) -> list[list[Row]]:
    """Filas agrupadas por el elemento del catálogo de esa columna."""
    groups: dict[int, list[Row]] = defaultdict(list)
    for row in rows:
        groups[row[column].id].append(row)
    return list(groups.values())


def _partida_hours(rows: list[Row]) -> PartidaHours:
    partida = rows[0][3]
    return PartidaHours(
        partida_id=partida.id,
        partida_codigo=partida.codigo,
        partida_descripcion=partida.descripcion,
        partida_activo=partida.activo,
        **_figures(r[0] for r in rows),
    )


def _chapter_hours(rows: list[Row]) -> ChapterHours:
    chapter = rows[0][2]
    return ChapterHours(
        chapter_id=chapter.id,
        chapter_codigo=chapter.codigo,
        chapter_descripcion=chapter.descripcion,
        chapter_activo=chapter.activo,
        partidas=sorted(
            (_partida_hours(g) for g in _group(rows, 3)),
            key=lambda p: code_key(p.partida_codigo),
        ),
        **_figures(r[0] for r in rows),
    )


def by_project(rows: list[Row]) -> list[ProjectHours]:
    """Horas por proyecto (por nombre) y, dentro, por capítulo y partida (por
    código)."""
    result = []
    for group in _group(rows, 1):
        project = group[0][1]
        result.append(
            ProjectHours(
                project_id=project.id,
                project_nombre=project.nombre,
                project_activo=project.activo,
                chapters=sorted(
                    (_chapter_hours(g) for g in _group(group, 2)),
                    key=lambda c: code_key(c.chapter_codigo),
                ),
                **_figures(r[0] for r in group),
            )
        )
    return sorted(result, key=lambda p: (p.project_nombre.lower(), p.project_id))


def _totals(rows: list[Row]) -> dict[str, Decimal]:
    figures = _figures(r[0] for r in rows)
    return {
        "total": figures["hours"],
        "total_enviado": figures["enviadas"],
        "total_borrador": figures["borrador"],
    }


def week_summary(db: Session, user: User, monday: date) -> WeekSummaryOut:
    check_monday(monday)
    sunday = monday + timedelta(days=6)
    rows = user_rows(db, user.id, monday, sunday)
    return WeekSummaryOut(
        week_start=monday,
        week_end=sunday,
        estado=group_status(r[0].status for r in rows),
        jornada_diaria=user.jornada_diaria,
        objetivo=user.jornada_diaria * 5,
        projects=by_project(rows),
        **_totals(rows),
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
    rows = user_rows(db, user.id, first, last)
    mondays = (week_start(first) + timedelta(weeks=i) for i in range(6))
    per_week: dict[date, list[TimeEntry]] = {m: [] for m in mondays if m <= last}
    for entry, *_ in rows:
        per_week[week_start(entry.date)].append(entry)
    return MonthSummaryOut(
        month=first.strftime("%Y-%m"),
        start=first,
        end=last,
        weeks=[
            MonthWeek(
                week_start=monday,
                estado=group_status(e.status for e in entries),
                hours=sum((e.hours for e in entries), ZERO),
            )
            for monday, entries in per_week.items()
        ],
        projects=by_project(rows),
        **_totals(rows),
    )
