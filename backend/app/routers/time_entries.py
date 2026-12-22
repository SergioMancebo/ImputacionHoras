"""Imputaciones del usuario autenticado (empleado o admin)."""

from datetime import date

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.clock import today_local
from app.db import get_db
from app.deps import get_current_user
from app.models import User
from app.routers.errors import http_error
from app.schemas.time_entries import (
    EntryIds,
    EntryIn,
    EntryWriteOut,
    StatusChangeOut,
    WeekOut,
)
from app.services import submissions
from app.services import time_entries as service
from app.services.errors import EntryError

router = APIRouter(tags=["time-entries"])


@router.get("/weeks/{monday}", response_model=WeekOut)
def get_week(
    monday: date,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    today: date = Depends(today_local),
) -> WeekOut:
    try:
        return service.get_week(db, user, monday, today)
    except EntryError as exc:
        raise http_error(exc) from exc


@router.post(
    "/time-entries", response_model=EntryWriteOut, status_code=status.HTTP_201_CREATED
)
def create_entry(
    data: EntryIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EntryWriteOut:
    try:
        return service.create_entry(db, user, data)
    except EntryError as exc:
        raise http_error(exc) from exc


@router.post("/time-entries/submit", response_model=StatusChangeOut)
def submit_entries(
    data: EntryIds,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StatusChangeOut:
    """Envía solo las imputaciones propias indicadas; todo o nada."""
    try:
        return submissions.submit_entries(db, user, data.ids)
    except EntryError as exc:
        raise http_error(exc) from exc


@router.put("/time-entries/{entry_id}", response_model=EntryWriteOut)
def update_entry(
    entry_id: int,
    data: EntryIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EntryWriteOut:
    try:
        return service.update_entry(db, user, entry_id, data)
    except EntryError as exc:
        raise http_error(exc) from exc


@router.delete("/time-entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entry(
    entry_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    try:
        service.delete_entry(db, user, entry_id)
    except EntryError as exc:
        raise http_error(exc) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
