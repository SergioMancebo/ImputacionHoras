"""Configuración leída de variables de entorno o del `.env` de la raíz del repo."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ROOT_ENV_FILE, env_file_encoding="utf-8", extra="ignore"
    )

    database_url: str
    test_database_url: str = ""
    cors_origins: str = "http://localhost:3000"

    jwt_secret: str
    jwt_expire_minutes: int = 480

    # Primer administrador: se crea al arrancar si no hay ningún admin.
    admin_email: str = ""
    admin_password: str = ""
    admin_name: str = "Administrador"

    # Zona horaria para saber qué día es "hoy" (no se imputan fechas futuras).
    app_timezone: str = "Europe/Madrid"

    # Contraseña de los empleados de prueba que crea `python -m app.seed`.
    seed_password: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
