"""API de gestión de usuarios: solo admin."""

import pytest
from fastapi.testclient import TestClient

from tests.conftest import login

NUEVO = {
    "nombre": "Luis Pérez",
    "email": "Luis@Example.com",
    "password": "luis-pass-1",
    "jornada_diaria": "7.5",
}


def test_admin_crea_un_empleado(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    response = client.post("/users", headers=admin_headers, json=NUEVO)

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == "luis@example.com"
    assert body["rol"] == "employee"
    assert body["jornada_diaria"] == "7.50"
    assert body["activo"] is True
    # El empleado ya puede entrar con su contraseña.
    login(client, "luis@example.com", "luis-pass-1")


def test_jornada_por_defecto_es_8(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    data = {k: v for k, v in NUEVO.items() if k != "jornada_diaria"}
    body = client.post("/users", headers=admin_headers, json=data).json()

    assert body["jornada_diaria"] == "8.00"


def test_email_repetido_da_409(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    client.post("/users", headers=admin_headers, json=NUEVO)
    response = client.post(
        "/users", headers=admin_headers, json={**NUEVO, "email": "LUIS@example.com"}
    )

    assert response.status_code == 409


@pytest.mark.parametrize(
    "cambio",
    [
        {"jornada_diaria": "0"},
        {"jornada_diaria": "24.5"},
        {"password": "corta"},
        {"email": "no-es-un-email"},
        {"rol": "manager"},
        {"nombre": "   "},
    ],
)
def test_datos_invalidos_dan_422(
    client: TestClient, admin_headers: dict[str, str], cambio: dict
) -> None:
    response = client.post("/users", headers=admin_headers, json={**NUEVO, **cambio})

    assert response.status_code == 422


def test_admin_lista_los_usuarios(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    client.post("/users", headers=admin_headers, json=NUEVO)

    response = client.get("/users", headers=admin_headers)

    assert response.status_code == 200
    emails = [u["email"] for u in response.json()]
    assert set(emails) == {"admin-test@example.com", "luis@example.com"}


def test_admin_edita_rol_jornada_y_estado(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    user = client.post("/users", headers=admin_headers, json=NUEVO).json()

    response = client.patch(
        f"/users/{user['id']}",
        headers=admin_headers,
        json={"rol": "admin", "jornada_diaria": "6", "activo": False},
    )

    assert response.status_code == 200
    body = response.json()
    assert (body["rol"], body["jornada_diaria"], body["activo"]) == (
        "admin",
        "6.00",
        False,
    )


def test_admin_restablece_la_contrasena(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    user = client.post("/users", headers=admin_headers, json=NUEVO).json()

    client.patch(
        f"/users/{user['id']}", headers=admin_headers, json={"password": "nueva-pass-9"}
    )

    login(client, "luis@example.com", "nueva-pass-9")


def test_editar_usuario_inexistente_da_404(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    response = client.patch("/users/999", headers=admin_headers, json={"activo": False})

    assert response.status_code == 404


@pytest.mark.parametrize(
    ("cambio", "mensaje"),
    [
        ({"activo": False}, "No puedes desactivar tu propio usuario"),
        ({"rol": "employee"}, "No puedes quitarte el rol de administrador"),
    ],
)
def test_admin_no_puede_bloquearse_a_si_mismo(
    client: TestClient, admin_headers: dict[str, str], cambio: dict, mensaje: str
) -> None:
    me = client.get("/auth/me", headers=admin_headers).json()

    response = client.patch(f"/users/{me['id']}", headers=admin_headers, json=cambio)

    assert response.status_code == 400
    assert response.json()["detail"] == mensaje


def test_admin_si_puede_cambiar_su_propia_jornada(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    me = client.get("/auth/me", headers=admin_headers).json()

    response = client.patch(
        f"/users/{me['id']}", headers=admin_headers, json={"jornada_diaria": "7"}
    )

    assert response.status_code == 200
    assert response.json()["jornada_diaria"] == "7.00"


@pytest.mark.parametrize(
    ("metodo", "ruta", "json"),
    [
        ("get", "/users", None),
        ("post", "/users", NUEVO),
        ("patch", "/users/1", {"activo": False}),
    ],
)
def test_empleado_no_gestiona_usuarios(
    client: TestClient,
    employee_headers: dict[str, str],
    metodo: str,
    ruta: str,
    json: dict | None,
) -> None:
    response = client.request(metodo, ruta, headers=employee_headers, json=json)

    assert response.status_code == 403


@pytest.mark.parametrize(
    ("metodo", "ruta"), [("get", "/users"), ("post", "/users"), ("patch", "/users/1")]
)
def test_sin_sesion_no_hay_acceso(client: TestClient, metodo: str, ruta: str) -> None:
    assert client.request(metodo, ruta, json={}).status_code == 401
