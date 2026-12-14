"""Envío de la propia semana y resúmenes del usuario autenticado; devolución a
borrador y lista de semanas enviadas para el admin."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.clock import today_local, week_start
from app.db import get_db
from app.deps import get_current_user, require_admin
from app.models import User
from app.schemas.weeks import (
    MonthSummaryOut,
    SubmittedWeekOut,
    WeekStateOut,
    WeekSummaryOut,
)
from app.services import errors, summaries, weeks

router = APIRouter(tags=["weeks"])

_CODES = {
    errors.NotFoundError: status.HTTP_404_NOT_FOUND,
    errors.ConflictError: status.HTTP_409_CONFLICT,
    errors.InvalidEntryError: status.HTTP_422_UNPROCESSABLE_CONTENT,
}


def _http(exc: errors.EntryError) -> HTTPException:
    return HTTPException(_CODES[type(exc)], str(exc))


@router.post("/weeks/{monday}/submit", response_model=WeekStateOut)
def submit_week(
    monday: date,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    today: date = Depends(today_local),
) -> WeekStateOut:
    try:
        return weeks.submit_week(db, user, monday, today)
    except errors.EntryError as exc:
        raise _http(exc) from exc


@router.get("/summaries/week/{monday}", response_model=WeekSummaryOut)
def week_summary(
    monday: date,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WeekSummaryOut:
    try:
        return summaries.week_summary(db, user, monday)
    except errors.EntryError as exc:
        raise _http(exc) from exc


@router.get("/summaries/month/{month}", response_model=MonthSummaryOut)
def month_summary(
    month: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MonthSummaryOut:
    try:
        return summaries.month_summary(db, user, month)
    except errors.EntryError as exc:
        raise _http(exc) from exc


@router.get("/admin/weeks", response_model=list[SubmittedWeekOut])
def list_submitted(
    user_id: int | None = None,
    semana: date | None = None,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[SubmittedWeekOut]:
    """Semanas enviadas; `semana` admite cualquier día y se lleva a su lunes."""
    monday = week_start(semana) if semana else None
    return weeks.list_submitted(db, user_id=user_id, monday=monday)


@router.post("/admin/weeks/{user_id}/{monday}/reopen", response_model=WeekStateOut)
def reopen_week(
    user_id: int,
    monday: date,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> WeekStateOut:
    try:
        return weeks.reopen_week(db, user_id, monday)
    except errors.EntryError as exc:
        raise _http(exc) from exc
