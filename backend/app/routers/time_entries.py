"""Imputaciones del usuario autenticado (empleado o admin)."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.clock import today_local
from app.db import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas.time_entries import EntryIn, EntryWriteOut, WeekOut
from app.services import time_entries as service

router = APIRouter(tags=["time-entries"])

_CODES = {
    service.NotFoundError: status.HTTP_404_NOT_FOUND,
    service.ConflictError: status.HTTP_409_CONFLICT,
    service.InvalidEntryError: status.HTTP_422_UNPROCESSABLE_CONTENT,
}


def _http(exc: service.EntryError) -> HTTPException:
    return HTTPException(_CODES[type(exc)], str(exc))


@router.get("/weeks/{monday}", response_model=WeekOut)
def get_week(
    monday: date,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    today: date = Depends(today_local),
) -> WeekOut:
    try:
        return service.get_week(db, user, monday, today)
    except service.EntryError as exc:
        raise _http(exc) from exc


@router.post(
    "/time-entries", response_model=EntryWriteOut, status_code=status.HTTP_201_CREATED
)
def create_entry(
    data: EntryIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    today: date = Depends(today_local),
) -> EntryWriteOut:
    try:
        return service.create_entry(db, user, data, today)
    except service.EntryError as exc:
        raise _http(exc) from exc


@router.put("/time-entries/{entry_id}", response_model=EntryWriteOut)
def update_entry(
    entry_id: int,
    data: EntryIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    today: date = Depends(today_local),
) -> EntryWriteOut:
    try:
        return service.update_entry(db, user, entry_id, data, today)
    except service.EntryError as exc:
        raise _http(exc) from exc


@router.delete("/time-entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entry(
    entry_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    try:
        service.delete_entry(db, user, entry_id)
    except service.EntryError as exc:
        raise _http(exc) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
