"""Qué día es hoy en la zona horaria de la empresa, y semanas ISO."""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from app.config import get_settings


def today_local() -> date:
    """Dependencia de FastAPI: las pruebas la sustituyen para fijar "hoy"."""
    return datetime.now(ZoneInfo(get_settings().app_timezone)).date()


def week_start(day: date) -> date:
    """Lunes ISO de la semana de `day`."""
    return day - timedelta(days=day.weekday())


def week_days(monday: date) -> list[date]:
    return [monday + timedelta(days=i) for i in range(7)]
