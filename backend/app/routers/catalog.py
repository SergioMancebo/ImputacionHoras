"""Proyectos y tareas. Gestión: solo admin. Catálogo activo: cualquier usuario."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user, require_admin
from app.schemas.catalog import (
    CatalogProject,
    ProjectCreate,
    ProjectOut,
    ProjectUpdate,
    TaskCreate,
    TaskUpdate,
)
from app.services import catalog as service

router = APIRouter(tags=["catalog"])
admin = [Depends(require_admin)]


def _http(exc: service.CatalogError) -> HTTPException:
    code = (
        status.HTTP_404_NOT_FOUND
        if isinstance(exc, service.NotFoundError)
        else status.HTTP_409_CONFLICT
    )
    return HTTPException(code, str(exc))


@router.get("/projects", response_model=list[ProjectOut], dependencies=admin)
def list_projects(db: Session = Depends(get_db)) -> list[ProjectOut]:
    return service.list_projects(db)


@router.post(
    "/projects",
    response_model=ProjectOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=admin,
)
def create_project(data: ProjectCreate, db: Session = Depends(get_db)) -> ProjectOut:
    try:
        return service.create_project(db, data)
    except service.CatalogError as exc:
        raise _http(exc) from exc


@router.patch("/projects/{project_id}", response_model=ProjectOut, dependencies=admin)
def update_project(
    project_id: int, data: ProjectUpdate, db: Session = Depends(get_db)
) -> ProjectOut:
    try:
        return service.update_project(db, project_id, data)
    except service.CatalogError as exc:
        raise _http(exc) from exc


@router.post(
    "/projects/{project_id}/tasks",
    response_model=ProjectOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=admin,
)
def create_task(
    project_id: int, data: TaskCreate, db: Session = Depends(get_db)
) -> ProjectOut:
    try:
        return service.create_task(db, project_id, data)
    except service.CatalogError as exc:
        raise _http(exc) from exc


@router.patch("/tasks/{task_id}", response_model=ProjectOut, dependencies=admin)
def update_task(
    task_id: int, data: TaskUpdate, db: Session = Depends(get_db)
) -> ProjectOut:
    try:
        return service.update_task(db, task_id, data)
    except service.CatalogError as exc:
        raise _http(exc) from exc


@router.get(
    "/catalog",
    response_model=list[CatalogProject],
    dependencies=[Depends(get_current_user)],
)
def active_catalog(db: Session = Depends(get_db)) -> list[CatalogProject]:
    return service.active_catalog(db)
