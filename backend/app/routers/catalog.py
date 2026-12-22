"""Proyectos, capítulos y partidas. Gestión: solo admin, y cada cambio devuelve
el proyecto entero. Catálogo activo: cualquier usuario."""

from fastapi import APIRouter, Depends, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user, require_admin
from app.schemas.catalog import (
    CatalogProject,
    ChapterCreate,
    ChapterUpdate,
    PartidaCreate,
    PartidaUpdate,
    ProjectCreate,
    ProjectOut,
    ProjectUpdate,
)
from app.services import catalog as service

router = APIRouter(tags=["catalog"])
admin = [Depends(require_admin)]
CREATED = status.HTTP_201_CREATED


def catalog_error(_: Request, exc: service.CatalogError) -> JSONResponse:
    """404 si no existe y 409 si el nombre o el código está repetido."""
    missing = isinstance(exc, service.NotFoundError)
    code = status.HTTP_404_NOT_FOUND if missing else status.HTTP_409_CONFLICT
    return JSONResponse(status_code=code, content={"detail": str(exc)})


@router.get("/projects", response_model=list[ProjectOut], dependencies=admin)
def list_projects(db: Session = Depends(get_db)) -> list[ProjectOut]:
    return service.list_projects(db)


@router.post(
    "/projects", response_model=ProjectOut, status_code=CREATED, dependencies=admin
)
def create_project(data: ProjectCreate, db: Session = Depends(get_db)) -> ProjectOut:
    return service.create_project(db, data)


@router.patch("/projects/{project_id}", response_model=ProjectOut, dependencies=admin)
def update_project(
    project_id: int, data: ProjectUpdate, db: Session = Depends(get_db)
) -> ProjectOut:
    return service.update_project(db, project_id, data)


@router.post(
    "/projects/{project_id}/chapters",
    response_model=ProjectOut,
    status_code=CREATED,
    dependencies=admin,
)
def create_chapter(
    project_id: int, data: ChapterCreate, db: Session = Depends(get_db)
) -> ProjectOut:
    return service.create_chapter(db, project_id, data)


@router.patch("/chapters/{chapter_id}", response_model=ProjectOut, dependencies=admin)
def update_chapter(
    chapter_id: int, data: ChapterUpdate, db: Session = Depends(get_db)
) -> ProjectOut:
    return service.update_chapter(db, chapter_id, data)


@router.post(
    "/chapters/{chapter_id}/partidas",
    response_model=ProjectOut,
    status_code=CREATED,
    dependencies=admin,
)
def create_partida(
    chapter_id: int, data: PartidaCreate, db: Session = Depends(get_db)
) -> ProjectOut:
    return service.create_partida(db, chapter_id, data)


@router.patch("/partidas/{partida_id}", response_model=ProjectOut, dependencies=admin)
def update_partida(
    partida_id: int, data: PartidaUpdate, db: Session = Depends(get_db)
) -> ProjectOut:
    return service.update_partida(db, partida_id, data)


@router.get(
    "/catalog",
    response_model=list[CatalogProject],
    dependencies=[Depends(get_current_user)],
)
def active_catalog(db: Session = Depends(get_db)) -> list[CatalogProject]:
    return service.active_catalog(db)
