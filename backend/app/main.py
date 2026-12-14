"""Punto de entrada de la API: `uvicorn app.main:app --reload`."""

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db

app = FastAPI(title="Imputación de horas")

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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
