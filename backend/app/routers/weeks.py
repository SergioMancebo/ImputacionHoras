"""Envío de la propia semana y resúmenes del usuario autenticado; semanas de
todo el equipo, envío en nombre de otro y devolución a borrador para el admin."""

from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.clock import today_local
from app.db import get_db
from app.deps import get_current_user, require_admin
from app.models import User
from app.routers.errors import http_error
from app.schemas.weeks import (
    AdminWeekOut,
    MonthSummaryOut,
    WeekStateOut,
    WeekSummaryOut,
)
from app.services import admin_weeks, summaries, weeks
from app.services.errors import EntryError

router = APIRouter(tags=["weeks"])


@router.post("/weeks/{monday}/submit", response_model=WeekStateOut)
def submit_week(
    monday: date,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    today: date = Depends(today_local),
) -> WeekStateOut:
    try:
        return weeks.submit_week(db, user, monday, today)
    except EntryError as exc:
        raise http_error(exc) from exc


@router.get("/summaries/week/{monday}", response_model=WeekSummaryOut)
def week_summary(
    monday: date,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WeekSummaryOut:
    try:
        return summaries.week_summary(db, user, monday)
    except EntryError as exc:
        raise http_error(exc) from exc


@router.get("/summaries/month/{month}", response_model=MonthSummaryOut)
def month_summary(
    month: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MonthSummaryOut:
    try:
        return summaries.month_summary(db, user, month)
    except EntryError as exc:
        raise http_error(exc) from exc


@router.get("/admin/weeks", response_model=list[AdminWeekOut])
def list_weeks(
    estado: Literal["all", "draft", "submitted"] = "all",
    user_id: int | None = None,
    semana: date | None = None,
    desde: date | None = None,
    hasta: date | None = None,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
    today: date = Depends(today_local),
) -> list[AdminWeekOut]:
    """Semanas enviadas y pendientes. `semana` (cualquier día) equivale a
    desde = hasta = esa semana; sin fechas, las últimas 8 semanas."""
    if semana is not None:
        desde = hasta = semana
    filters = admin_weeks.WeekFilters(estado, user_id, desde, hasta)
    try:
        return admin_weeks.list_weeks(db, filters, today)
    except EntryError as exc:
        raise http_error(exc) from exc


@router.post("/admin/weeks/{user_id}/{monday}/submit", response_model=WeekStateOut)
def submit_week_for(
    user_id: int,
    monday: date,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
    today: date = Depends(today_local),
) -> WeekStateOut:
    try:
        return weeks.submit_week_for(db, admin, user_id, monday, today)
    except EntryError as exc:
        raise http_error(exc) from exc


@router.post("/admin/weeks/{user_id}/{monday}/reopen", response_model=WeekStateOut)
def reopen_week(
    user_id: int,
    monday: date,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> WeekStateOut:
    try:
        return weeks.reopen_week(db, user_id, monday)
    except EntryError as exc:
        raise http_error(exc) from exc
