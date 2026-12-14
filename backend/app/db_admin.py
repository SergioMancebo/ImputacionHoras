"""Crear, vaciar y migrar bases de datos (pruebas, e2e y arranque en local)."""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import make_url, text

from app.db import make_engine

BACKEND_DIR = Path(__file__).resolve().parents[1]
# Solo se pueden borrar BDs desechables, nunca la de desarrollo ni la real.
DISPOSABLE_SUFFIXES = ("_test", "_e2e")


def _server_engine(url: str):
    server = make_url(url).set(database="postgres")
    return make_engine(server.render_as_string(hide_password=False))


def ensure_database_exists(url: str) -> None:
    name = make_url(url).database
    engine = _server_engine(url)
    try:
        with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as c:
            exists = c.execute(
                text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": name}
            ).scalar()
            if not exists:
                c.execute(text(f'CREATE DATABASE "{name}"'))
    finally:
        engine.dispose()


def drop_database(url: str) -> None:
    name = make_url(url).database or ""
    if not name.endswith(DISPOSABLE_SUFFIXES):
        raise ValueError(f"Me niego a borrar '{name}': no es una BD desechable")
    engine = _server_engine(url)
    try:
        with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as c:
            c.execute(text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
    finally:
        engine.dispose()


def alembic_config(url: str) -> Config:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    cfg.attributes["database_url"] = url
    cfg.attributes["configure_logger"] = False
    return cfg


def migrate(url: str) -> None:
    command.upgrade(alembic_config(url), "head")
