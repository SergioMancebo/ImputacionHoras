from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

from app.models import User
from app.services.users import ensure_first_admin
from tests.conftest import ADMIN_EMAIL, ADMIN_PASSWORD, login


def test_al_arrancar_se_crea_el_primer_admin_desde_env(
    client: TestClient, engine: Engine
) -> None:
    with Session(engine) as db:
        admin = db.scalar(select(User).where(User.email == ADMIN_EMAIL))

    assert admin is not None
    assert admin.rol == "admin"
    assert admin.activo is True
    assert admin.password_hash != ADMIN_PASSWORD


def test_el_primer_admin_no_se_duplica(engine: Engine) -> None:
    with Session(engine) as db:
        assert ensure_first_admin(db, "a@example.com", "pass-1234", "A") is True
        assert ensure_first_admin(db, "b@example.com", "pass-1234", "B") is False
        assert db.scalar(select(func.count()).select_from(User)) == 1


def test_sin_credenciales_en_env_no_se_crea_admin(engine: Engine) -> None:
    with Session(engine) as db:
        assert ensure_first_admin(db, "", "", "A") is False
        assert db.scalar(select(func.count()).select_from(User)) == 0


def test_login_valido_devuelve_token_y_usuario(client: TestClient) -> None:
    response = client.post(
        "/auth/login", json={"email": ADMIN_EMAIL.upper(), "password": ADMIN_PASSWORD}
    )

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["expires_in"] == 60 * 60
    assert body["user"]["email"] == ADMIN_EMAIL
    assert "password_hash" not in body["user"]


def test_login_con_contrasena_incorrecta_falla(client: TestClient) -> None:
    response = client.post(
        "/auth/login", json={"email": ADMIN_EMAIL, "password": "mala-contraseña"}
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Email o contraseña incorrectos"


def test_login_con_email_inexistente_falla_igual(client: TestClient) -> None:
    response = client.post(
        "/auth/login", json={"email": "nadie@example.com", "password": "da-igual"}
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Email o contraseña incorrectos"


def test_usuario_desactivado_no_puede_entrar(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    created = client.post(
        "/users",
        headers=admin_headers,
        json={"nombre": "Luis", "email": "luis@example.com", "password": "luis-pass"},
    ).json()
    client.patch(
        f"/users/{created['id']}", headers=admin_headers, json={"activo": False}
    )

    response = client.post(
        "/auth/login", json={"email": "luis@example.com", "password": "luis-pass"}
    )

    assert response.status_code == 403
    assert response.json()["detail"] == "Usuario desactivado"


def test_token_de_usuario_desactivado_deja_de_valer(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    created = client.post(
        "/users",
        headers=admin_headers,
        json={"nombre": "Luis", "email": "luis@example.com", "password": "luis-pass"},
    ).json()
    luis = login(client, "luis@example.com", "luis-pass")
    assert client.get("/auth/me", headers=luis).status_code == 200

    client.patch(
        f"/users/{created['id']}", headers=admin_headers, json={"activo": False}
    )

    assert client.get("/auth/me", headers=luis).status_code == 401


def test_me_devuelve_el_usuario_del_token(
    client: TestClient, employee_headers: dict[str, str]
) -> None:
    response = client.get("/auth/me", headers=employee_headers)

    assert response.status_code == 200
    assert response.json()["email"] == "ana@example.com"
    assert response.json()["rol"] == "employee"


def test_me_sin_token_o_con_token_falso_es_401(client: TestClient) -> None:
    assert client.get("/auth/me").status_code == 401
    bad = {"Authorization": "Bearer no-es-un-jwt"}
    assert client.get("/auth/me", headers=bad).status_code == 401
