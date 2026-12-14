from collections.abc import Iterator

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db import get_db, make_engine
from app.main import app


def test_health_ok_con_postgres_real(client: TestClient) -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


def test_health_503_si_postgres_no_responde() -> None:
    # Puerto 1: no hay ningún Postgres escuchando.
    dead = make_engine("postgresql+psycopg://nadie:nada@127.0.0.1:1/ninguna")

    def override_get_db() -> Iterator[Session]:
        with Session(dead) as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        response = TestClient(app).get("/health")
    finally:
        app.dependency_overrides.clear()
        dead.dispose()

    assert response.status_code == 503
    assert response.json() == {"status": "error", "database": "error"}


def test_cors_permite_el_frontend(client: TestClient) -> None:
    response = client.get("/health", headers={"Origin": "http://localhost:3000"})

    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
