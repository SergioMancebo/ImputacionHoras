"""Punto de entrada de la API: `uvicorn app.main:app --reload`."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db, get_engine
from app.routers import admin, auth, catalog, summaries, time_entries, users
from app.services.catalog import CatalogError
from app.services.users import ensure_first_admin

log = logging.getLogger(__name__)


def bootstrap_admin() -> None:
    """Crea el primer admin desde .env. Si la BD no responde, la API arranca
    igualmente y /health lo indica."""
    settings = get_settings()
    try:
        with Session(get_engine()) as db:
            ensure_first_admin(
                db, settings.admin_email, settings.admin_password, settings.admin_name
            )
    except SQLAlchemyError:
        log.exception("No se ha podido comprobar el primer admin")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    bootstrap_admin()
    yield


app = FastAPI(title="Imputación de horas", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_exception_handler(CatalogError, catalog.catalog_error)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(catalog.router)
app.include_router(time_entries.router)
app.include_router(summaries.router)
app.include_router(admin.router)


@app.get("/health")
def health(db: Session = Depends(get_db)) -> JSONResponse:
    """Comprueba que la API responde y que hay conexión real con Postgres."""
    try:
        db.execute(text("SELECT 1")).scalar_one()
    except SQLAlchemyError:
        return JSONResponse(
            status_code=503, content={"status": "error", "database": "error"}
        )
    return JSONResponse(content={"status": "ok", "database": "ok"})
