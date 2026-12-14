"""Las pruebas usan una BD Postgres propia (por defecto `<POSTGRES_DB>_test`).

Se crea si no existe, se le aplican las migraciones y se vacía antes de cada
prueba. Las claves de pruebas se fijan aquí, sin depender de los valores de .env.
"""

import os
from collections.abc import Iterator

from sqlalchemy import make_url

from app.config import Settings


def _resolve_test_database_url() -> str:
    settings = Settings()
    if settings.test_database_url:
        return settings.test_database_url
    url = make_url(settings.database_url)
    return url.set(database=f"{url.database}_test").render_as_string(
        hide_password=False
    )


# Antes de importar la app: la app entera (incluido el arranque) usa la BD de pruebas.
TEST_DATABASE_URL = _resolve_test_database_url()
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ["JWT_SECRET"] = "clave-de-pruebas-" + "x" * 48
os.environ["JWT_EXPIRE_MINUTES"] = "60"
os.environ["ADMIN_EMAIL"] = "admin-test@example.com"
os.environ["ADMIN_PASSWORD"] = "admin-test-pass"
os.environ["SEED_PASSWORD"] = "seed-test-pass"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import Engine, text  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.db import get_engine  # noqa: E402
from app.db_admin import ensure_database_exists, migrate  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402

pytest_plugins = ["tests.time_fixtures", "tests.admin_fixtures"]

ADMIN_EMAIL = os.environ["ADMIN_EMAIL"]
ADMIN_PASSWORD = os.environ["ADMIN_PASSWORD"]


@pytest.fixture(scope="session")
def engine() -> Iterator[Engine]:
    get_settings.cache_clear()
    get_engine.cache_clear()
    settings = get_settings()
    assert make_url(settings.database_url).database.endswith("_test")
    ensure_database_exists(settings.database_url)
    migrate(settings.database_url)
    eng = get_engine()
    yield eng
    eng.dispose()


@pytest.fixture(autouse=True)
def clean_db(engine: Engine) -> None:
    """Cada prueba empieza con las tablas vacías."""
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))


@pytest.fixture
def client(engine: Engine) -> Iterator[TestClient]:
    """Cliente HTTP. Al arrancar la app se crea el primer admin."""
    with TestClient(app) as c:
        yield c


def login(client: TestClient, email: str, password: str) -> dict[str, str]:
    response = client.post("/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture
def admin_headers(client: TestClient) -> dict[str, str]:
    return login(client, ADMIN_EMAIL, ADMIN_PASSWORD)


@pytest.fixture
def employee_headers(
    client: TestClient, admin_headers: dict[str, str]
) -> dict[str, str]:
    response = client.post(
        "/users",
        headers=admin_headers,
        json={"nombre": "Ana", "email": "ana@example.com", "password": "ana-pass-1"},
    )
    assert response.status_code == 201, response.text
    return login(client, "ana@example.com", "ana-pass-1")
