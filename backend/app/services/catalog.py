"""Catálogo de proyectos y tareas. Las horas estimadas de un proyecto son
siempre la suma calculada de las de sus tareas."""

from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models import Project, Task
from app.schemas.catalog import (
    CatalogProject,
    CatalogTask,
    ProjectCreate,
    ProjectOut,
    ProjectUpdate,
    TaskCreate,
    TaskOut,
    TaskUpdate,
)


class CatalogError(Exception):
    """Error de negocio con un mensaje para mostrar al usuario."""


class DuplicateNameError(CatalogError):
    pass


class NotFoundError(CatalogError):
    pass


def estimated_totals(tasks: list[Task]) -> tuple[Decimal, Decimal]:
    """(total de todas las tareas, total solo de las activas)."""
    total = sum((t.horas_estimadas for t in tasks), Decimal("0.00"))
    active = sum((t.horas_estimadas for t in tasks if t.activo), Decimal("0.00"))
    return total, active


def project_out(project: Project) -> ProjectOut:
    total, active = estimated_totals(project.tasks)
    return ProjectOut(
        id=project.id,
        nombre=project.nombre,
        cliente_departamento=project.cliente_departamento,
        activo=project.activo,
        horas_estimadas_total=total,
        horas_estimadas_activas=active,
        tasks=[TaskOut.model_validate(t) for t in project.tasks],
    )


def _projects_query():
    return (
        select(Project)
        .options(selectinload(Project.tasks))
        .order_by(func.lower(Project.nombre), Project.id)
    )


def list_projects(db: Session) -> list[ProjectOut]:
    return [project_out(p) for p in db.scalars(_projects_query())]


def get_project(db: Session, project_id: int) -> Project:
    project = db.scalar(_projects_query().where(Project.id == project_id))
    if project is None:
        raise NotFoundError("Proyecto no encontrado")
    return project


def _check_project_name(db: Session, nombre: str, exclude_id: int | None) -> None:
    query = select(Project.id).where(func.lower(Project.nombre) == nombre.lower())
    if exclude_id is not None:
        query = query.where(Project.id != exclude_id)
    if db.scalar(query) is not None:
        raise DuplicateNameError("Ya existe un proyecto con ese nombre")


def _check_task_name(
    db: Session, project_id: int, nombre: str, exclude_id: int | None
) -> None:
    query = select(Task.id).where(
        Task.project_id == project_id, func.lower(Task.nombre) == nombre.lower()
    )
    if exclude_id is not None:
        query = query.where(Task.id != exclude_id)
    if db.scalar(query) is not None:
        raise DuplicateNameError("Ese proyecto ya tiene una tarea con ese nombre")


def create_project(db: Session, data: ProjectCreate) -> ProjectOut:
    _check_project_name(db, data.nombre, None)
    project = Project(**data.model_dump())
    db.add(project)
    db.commit()
    return project_out(get_project(db, project.id))


def update_project(db: Session, project_id: int, data: ProjectUpdate) -> ProjectOut:
    project = get_project(db, project_id)
    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    if "nombre" in changes:
        _check_project_name(db, changes["nombre"], project.id)
    for field, value in changes.items():
        setattr(project, field, value)
    db.commit()
    return project_out(get_project(db, project_id))


def create_task(db: Session, project_id: int, data: TaskCreate) -> ProjectOut:
    """Crea la tarea dentro de su proyecto y devuelve el proyecto con el total."""
    get_project(db, project_id)
    _check_task_name(db, project_id, data.nombre, None)
    db.add(Task(project_id=project_id, **data.model_dump()))
    db.commit()
    db.expire_all()
    return project_out(get_project(db, project_id))


def update_task(db: Session, task_id: int, data: TaskUpdate) -> ProjectOut:
    task = db.get(Task, task_id)
    if task is None:
        raise NotFoundError("Tarea no encontrada")
    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    if "nombre" in changes:
        _check_task_name(db, task.project_id, changes["nombre"], task.id)
    for field, value in changes.items():
        setattr(task, field, value)
    db.commit()
    db.expire_all()
    return project_out(get_project(db, task.project_id))


def active_catalog(db: Session) -> list[CatalogProject]:
    """Proyectos activos con sus tareas activas, para los desplegables al imputar."""
    projects = db.scalars(_projects_query().where(Project.activo.is_(True)))
    return [
        CatalogProject(
            id=p.id,
            nombre=p.nombre,
            cliente_departamento=p.cliente_departamento,
            tasks=[CatalogTask(id=t.id, nombre=t.nombre) for t in p.tasks if t.activo],
        )
        for p in projects
    ]
