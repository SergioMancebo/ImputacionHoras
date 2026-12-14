from datetime import UTC, datetime, timedelta

import pytest

from app.db_admin import drop_database
from app.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)

SECRET = "s" * 64


def test_la_contrasena_se_guarda_hasheada_con_argon2() -> None:
    hashed = hash_password("secreto-123")

    assert hashed != "secreto-123"
    assert hashed.startswith("$argon2")
    assert verify_password("secreto-123", hashed)
    assert not verify_password("otra-cosa", hashed)


def test_verificar_sin_hash_siempre_falla() -> None:
    assert not verify_password("lo-que-sea", None)
    assert not verify_password("lo-que-sea", "no-es-un-hash")


def test_token_valido_devuelve_el_usuario() -> None:
    token = create_access_token(42, SECRET, expire_minutes=5)

    assert decode_access_token(token, SECRET) == 42


def test_token_caducado_no_vale() -> None:
    hace_una_hora = datetime.now(UTC) - timedelta(hours=1)
    token = create_access_token(42, SECRET, expire_minutes=5, now=hace_una_hora)

    assert decode_access_token(token, SECRET) is None


def test_token_firmado_con_otra_clave_no_vale() -> None:
    token = create_access_token(42, "o" * 64, expire_minutes=5)

    assert decode_access_token(token, SECRET) is None
    assert decode_access_token("basura", SECRET) is None


def test_no_se_puede_borrar_una_bd_que_no_sea_desechable() -> None:
    with pytest.raises(ValueError, match="desechable"):
        drop_database("postgresql+psycopg://u:p@localhost:5432/imputacion")
