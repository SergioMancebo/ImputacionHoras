"""Horas consumidas frente a estimadas, por proyecto, capítulo y partida.

- Estimadas: las de cada partida; las del capítulo y el proyecto son su suma.
- Consumidas: histórico de todas las fechas y usuarios (el presupuesto real).
- Consumidas en el filtro: lo que entra en los filtros de la pantalla.
- Restante = estimadas − consumidas; % = consumidas / estimadas (vacío si no
  hay estimación, para no dividir por cero).
- Incluye proyectos, capítulos y partidas desactivados.
"""

from collections import defaultdict
from collections.abc import Sequence
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Chapter, Partida, Project, TimeEntry
from app.schemas.admin import (
    ChapterConsumption,
    Consumption,
    PartidaConsumption,
    ProjectConsumption,
)
from app.services.admin_entries import EntryFilters, filter_conditions
from app.services.catalog import by_code, projects_query

ZERO = Decimal("0.00")
type Hours = dict[int, Decimal]


def percentage(consumidas: Decimal, estimadas: Decimal) -> Decimal | None:
    if estimadas == 0:
        return None
    return (consumidas * 100 / estimadas).quantize(Decimal("0.1"))


def _figures(estimadas: Decimal, consumidas: Decimal, filtro: Decimal) -> dict:
    return {
        "estimadas": estimadas,
        "consumidas": consumidas,
        "consumidas_filtro": filtro,
        "restante": estimadas - consumidas,
        "porcentaje": percentage(consumidas, estimadas),
    }


def _sum(items: Sequence[Consumption]) -> dict:
    return _figures(
        sum((i.estimadas for i in items), ZERO),
        sum((i.consumidas for i in items), ZERO),
        sum((i.consumidas_filtro for i in items), ZERO),
    )


def _chapter(
    chapter: Chapter, partidas: list[Partida], historic: Hours, filtered: Hours
) -> ChapterConsumption:
    items = [
        PartidaConsumption(
            partida_id=p.id,
            partida_codigo=p.codigo,
            partida_descripcion=p.descripcion,
            partida_activo=p.activo,
            **_figures(p.horas_estimadas or ZERO, historic[p.id], filtered[p.id]),
        )
        for p in by_code(partidas)
    ]
    return ChapterConsumption(
        chapter_id=chapter.id,
        chapter_codigo=chapter.codigo,
        chapter_descripcion=chapter.descripcion,
        chapter_activo=chapter.activo,
        partidas=items,
        **_sum(items),
    )


def consumption(db: Session, f: EntryFilters) -> list[ProjectConsumption]:
    by_partida = select(TimeEntry.partida_id, func.sum(TimeEntry.hours)).group_by(
        TimeEntry.partida_id
    )
    historic: Hours = defaultdict(lambda: ZERO, db.execute(by_partida).all())
    filtered: Hours = defaultdict(
        lambda: ZERO, db.execute(by_partida.where(*filter_conditions(f))).all()
    )
    query = projects_query()
    if f.project_id is not None:
        query = query.where(Project.id == f.project_id)

    narrowed = f.chapter_id is not None or f.partida_id is not None
    result = []
    for project in db.scalars(query):
        chapters = []
        for chapter in by_code(project.chapters):
            if f.chapter_id not in (None, chapter.id):
                continue
            partidas = [p for p in chapter.partidas if f.partida_id in (None, p.id)]
            if partidas or f.partida_id is None:
                chapters.append(_chapter(chapter, partidas, historic, filtered))
        if narrowed and not chapters:
            continue
        result.append(
            ProjectConsumption(
                project_id=project.id,
                project_nombre=project.nombre,
                cliente_departamento=project.cliente_departamento,
                project_activo=project.activo,
                chapters=chapters,
                **_sum(chapters),
            )
        )
    return result
