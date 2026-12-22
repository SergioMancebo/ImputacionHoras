"""Catálogo Proyecto > Capítulo > Partida. Las horas estimadas de un capítulo o
de un proyecto son siempre la suma calculada de las de sus partidas."""

from collections.abc import Iterable
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models import Chapter, Partida, Project
from app.schemas.catalog import (
    CatalogChapter,
    CatalogPartida,
    CatalogProject,
    ChapterCreate,
    ChapterOut,
    ChapterUpdate,
    PartidaCreate,
    PartidaOut,
    PartidaUpdate,
    ProjectCreate,
    ProjectOut,
    ProjectUpdate,
)
from app.services.codes import code_key

ZERO = Decimal("0.00")


class CatalogError(Exception):
    """Error de negocio con un mensaje para mostrar al usuario."""


class DuplicateError(CatalogError):
    pass


class NotFoundError(CatalogError):
    pass


def by_code[T: (Chapter, Partida)](items: Iterable[T]) -> list[T]:
    return sorted(items, key=lambda item: code_key(item.codigo))


def estimated_total(partidas: Iterable[Partida]) -> Decimal:
    """Suma de estimadas; una partida sin estimación cuenta como 0."""
    return sum((p.horas_estimadas or ZERO for p in partidas), ZERO)


def chapter_out(chapter: Chapter) -> ChapterOut:
    return ChapterOut(
        id=chapter.id,
        project_id=chapter.project_id,
        codigo=chapter.codigo,
        descripcion=chapter.descripcion,
        activo=chapter.activo,
        horas_estimadas_total=estimated_total(chapter.partidas),
        partidas=[PartidaOut.model_validate(p) for p in by_code(chapter.partidas)],
    )


def project_out(project: Project) -> ProjectOut:
    active = [p for c in project.chapters if c.activo for p in c.partidas if p.activo]
    return ProjectOut(
        id=project.id,
        nombre=project.nombre,
        cliente_departamento=project.cliente_departamento,
        activo=project.activo,
        horas_estimadas_total=estimated_total(
            p for c in project.chapters for p in c.partidas
        ),
        horas_estimadas_activas=estimated_total(active),
        chapters=[chapter_out(c) for c in by_code(project.chapters)],
    )


def projects_query():
    return (
        select(Project)
        .options(selectinload(Project.chapters).selectinload(Chapter.partidas))
        .order_by(func.lower(Project.nombre), Project.id)
    )


def list_projects(db: Session) -> list[ProjectOut]:
    return [project_out(p) for p in db.scalars(projects_query())]


def get_project(db: Session, project_id: int) -> Project:
    project = db.scalar(projects_query().where(Project.id == project_id))
    if project is None:
        raise NotFoundError("Proyecto no encontrado")
    return project


def _saved(db: Session, project_id: int) -> ProjectOut:
    """Confirma los cambios y devuelve el proyecto entero con sus totales."""
    db.commit()
    db.expire_all()
    return project_out(get_project(db, project_id))


def _check_project_name(db: Session, nombre: str, exclude_id: int | None) -> None:
    query = select(Project.id).where(func.lower(Project.nombre) == nombre.lower())
    if exclude_id is not None:
        query = query.where(Project.id != exclude_id)
    if db.scalar(query) is not None:
        raise DuplicateError("Ya existe un proyecto con ese nombre")


def _check_code(
    db: Session,
    model: type[Chapter] | type[Partida],
    project_id: int,
    codigo: str,
    exclude_id: int | None = None,
) -> None:
    query = select(model.id).where(
        model.project_id == project_id, func.upper(model.codigo) == codigo.upper()
    )
    if exclude_id is not None:
        query = query.where(model.id != exclude_id)
    if db.scalar(query) is not None:
        what = "un capítulo" if model is Chapter else "una partida"
        raise DuplicateError(f"Ese proyecto ya tiene {what} con el código {codigo}")


def _apply(item: Project | Chapter | Partida, changes: dict) -> None:
    for field, value in changes.items():
        setattr(item, field, value)


def create_project(db: Session, data: ProjectCreate) -> ProjectOut:
    _check_project_name(db, data.nombre, None)
    project = Project(**data.model_dump())
    db.add(project)
    db.flush()
    return _saved(db, project.id)


def update_project(db: Session, project_id: int, data: ProjectUpdate) -> ProjectOut:
    project = get_project(db, project_id)
    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    if "nombre" in changes:
        _check_project_name(db, changes["nombre"], project.id)
    _apply(project, changes)
    return _saved(db, project_id)


def create_chapter(db: Session, project_id: int, data: ChapterCreate) -> ProjectOut:
    get_project(db, project_id)
    _check_code(db, Chapter, project_id, data.codigo)
    db.add(Chapter(project_id=project_id, **data.model_dump()))
    return _saved(db, project_id)


def _get_chapter(db: Session, chapter_id: int) -> Chapter:
    chapter = db.get(Chapter, chapter_id)
    if chapter is None:
        raise NotFoundError("Capítulo no encontrado")
    return chapter


def update_chapter(db: Session, chapter_id: int, data: ChapterUpdate) -> ProjectOut:
    chapter = _get_chapter(db, chapter_id)
    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    if "codigo" in changes:
        _check_code(db, Chapter, chapter.project_id, changes["codigo"], chapter.id)
    _apply(chapter, changes)
    return _saved(db, chapter.project_id)


def create_partida(db: Session, chapter_id: int, data: PartidaCreate) -> ProjectOut:
    chapter = _get_chapter(db, chapter_id)
    _check_code(db, Partida, chapter.project_id, data.codigo)
    db.add(
        Partida(
            project_id=chapter.project_id, chapter_id=chapter.id, **data.model_dump()
        )
    )
    return _saved(db, chapter.project_id)


def update_partida(db: Session, partida_id: int, data: PartidaUpdate) -> ProjectOut:
    partida = db.get(Partida, partida_id)
    if partida is None:
        raise NotFoundError("Partida no encontrada")
    # horas_estimadas en null es un cambio válido: quita la estimación.
    changes = {
        field: value
        for field, value in data.model_dump(exclude_unset=True).items()
        if value is not None or field == "horas_estimadas"
    }
    if "codigo" in changes:
        _check_code(db, Partida, partida.project_id, changes["codigo"], partida.id)
    _apply(partida, changes)
    return _saved(db, partida.project_id)


def _catalog_chapters(project: Project) -> list[CatalogChapter]:
    chapters = [
        CatalogChapter(
            id=c.id,
            codigo=c.codigo,
            descripcion=c.descripcion,
            partidas=[
                CatalogPartida(id=p.id, codigo=p.codigo, descripcion=p.descripcion)
                for p in by_code(c.partidas)
                if p.activo
            ],
        )
        for c in by_code(project.chapters)
        if c.activo
    ]
    return [c for c in chapters if c.partidas]


def active_catalog(db: Session) -> list[CatalogProject]:
    """Lo que se puede elegir al imputar: los tres niveles activos."""
    projects = [
        CatalogProject(
            id=p.id,
            nombre=p.nombre,
            cliente_departamento=p.cliente_departamento,
            chapters=_catalog_chapters(p),
        )
        for p in db.scalars(projects_query().where(Project.activo.is_(True)))
    ]
    return [p for p in projects if p.chapters]
