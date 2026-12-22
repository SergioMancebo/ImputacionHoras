"""Resúmenes de horas del usuario autenticado."""

from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import User
from app.routers.errors import http_error
from app.schemas.summaries import MonthSummaryOut, WeekSummaryOut
from app.services import summaries
from app.services.errors import EntryError

router = APIRouter(prefix="/summaries", tags=["summaries"])


@router.get("/week/{monday}", response_model=WeekSummaryOut)
def week_summary(
    monday: date,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WeekSummaryOut:
    try:
        return summaries.week_summary(db, user, monday)
    except EntryError as exc:
        raise http_error(exc) from exc


@router.get("/month/{month}", response_model=MonthSummaryOut)
def month_summary(
    month: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MonthSummaryOut:
    try:
        return summaries.month_summary(db, user, month)
    except EntryError as exc:
        raise http_error(exc) from exc
