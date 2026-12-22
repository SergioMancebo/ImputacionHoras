"""Panel del admin: imputaciones de todo el equipo, envío y devolución a
borrador, consumidas frente a estimadas y exportación, con los mismos filtros."""

import calendar
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.clock import today_local
from app.db import get_db
from app.deps import require_admin
from app.models import User
from app.routers.errors import http_error
from app.schemas.admin import AdminEntriesOut, ProjectConsumption, UserHours
from app.schemas.time_entries import EntryIds, StatusChangeOut
from app.services import admin_entries, consumption, export, submissions
from app.services.admin_entries import EntryFilters, EstadoFiltro
from app.services.errors import EntryError

router = APIRouter(prefix="/admin", tags=["admin"])

MEDIA = {
    "csv": "text/csv; charset=utf-8",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


def entry_filters(
    desde: date | None = None,
    hasta: date | None = None,
    user_id: int | None = None,
    project_id: int | None = None,
    chapter_id: int | None = None,
    partida_id: int | None = None,
    estado: EstadoFiltro = "all",
    today: date = Depends(today_local),
) -> EntryFilters:
    """Filtros de la URL. Sin fechas, el mes en curso."""
    try:
        return EntryFilters(
            desde=desde or today.replace(day=1),
            hasta=hasta
            or today.replace(day=calendar.monthrange(today.year, today.month)[1]),
            user_id=user_id,
            project_id=project_id,
            chapter_id=chapter_id,
            partida_id=partida_id,
            estado=estado,
        )
    except EntryError as exc:
        raise http_error(exc) from exc


Filters = Annotated[EntryFilters, Depends(entry_filters)]


@router.get("/entries", response_model=AdminEntriesOut)
def list_entries(
    filters: Filters,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminEntriesOut:
    return admin_entries.search_entries(db, filters, limit, offset)


@router.post("/entries/submit", response_model=StatusChangeOut)
def submit_entries(
    data: EntryIds,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> StatusChangeOut:
    """Envía esas imputaciones, de cualquier usuario, en su nombre."""
    try:
        return submissions.submit_entries(db, admin, data.ids, any_user=True)
    except EntryError as exc:
        raise http_error(exc) from exc


@router.post("/entries/reopen", response_model=StatusChangeOut)
def reopen_entries(
    data: EntryIds,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> StatusChangeOut:
    """Devuelve a borrador esas imputaciones, de cualquier usuario."""
    try:
        return submissions.reopen_entries(db, data.ids)
    except EntryError as exc:
        raise http_error(exc) from exc


@router.get("/hours-by-user", response_model=list[UserHours])
def get_hours_by_user(
    filters: Filters,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[UserHours]:
    return admin_entries.hours_by_user(db, filters)


@router.get("/entries/export.{fmt}")
def export_entries(
    fmt: str,
    filters: Filters,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    if fmt not in MEDIA:
        return Response(status_code=404)
    entries = admin_entries.all_entries(db, filters)
    content = export.to_csv(entries) if fmt == "csv" else export.to_xlsx(entries)
    name = export.filename(filters.desde, filters.hasta, fmt)
    return Response(
        content,
        media_type=MEDIA[fmt],
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )


@router.get("/consumption", response_model=list[ProjectConsumption])
def get_consumption(
    filters: Filters,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[ProjectConsumption]:
    return consumption.consumption(db, filters)
