"""Horas consumidas frente a estimadas, por proyecto y desglosadas por tarea.

- Estimadas: las de cada tarea; las del proyecto son su suma.
- Consumidas: histórico de todas las fechas y usuarios (el presupuesto real).
- Consumidas en el filtro: lo que entra en los filtros de la pantalla.
- Restante = estimadas − consumidas; % = consumidas / estimadas (vacío si no
  hay estimación, para no dividir por cero).
- Incluye proyectos y tareas desactivados.
"""

from collections import defaultdict
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models import Project, Task, TimeEntry
from app.schemas.admin import ProjectConsumption, TaskConsumption
from app.services.admin_entries import EntryFilters, apply_filters

ZERO = Decimal("0.00")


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


def consumption(db: Session, f: EntryFilters) -> list[ProjectConsumption]:
    by_task = select(TimeEntry.task_id, func.sum(TimeEntry.hours)).group_by(
        TimeEntry.task_id
    )
    historic: dict[int, Decimal] = defaultdict(lambda: ZERO, db.execute(by_task).all())
    filtered: dict[int, Decimal] = defaultdict(
        lambda: ZERO, db.execute(apply_filters(by_task, f)).all()
    )
    query = (
        select(Project)
        .options(selectinload(Project.tasks))
        .order_by(func.lower(Project.nombre), Project.id)
    )
    if f.project_id is not None:
        query = query.where(Project.id == f.project_id)

    result = []
    for project in db.scalars(query):
        tasks: list[Task] = sorted(
            project.tasks, key=lambda t: (t.nombre.lower(), t.id)
        )
        if f.task_id is not None:
            tasks = [t for t in tasks if t.id == f.task_id]
            if not tasks:
                continue
        items = [
            TaskConsumption(
                task_id=t.id,
                task_nombre=t.nombre,
                task_activo=t.activo,
                **_figures(t.horas_estimadas, historic[t.id], filtered[t.id]),
            )
            for t in tasks
        ]
        result.append(
            ProjectConsumption(
                project_id=project.id,
                project_nombre=project.nombre,
                cliente_departamento=project.cliente_departamento,
                project_activo=project.activo,
                tasks=items,
                **_figures(
                    sum((i.estimadas for i in items), ZERO),
                    sum((i.consumidas for i in items), ZERO),
                    sum((i.consumidas_filtro for i in items), ZERO),
                ),
            )
        )
    return result
