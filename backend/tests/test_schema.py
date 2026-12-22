"""El esquema migrado coincide con los modelos y cumple las decisiones de PLAN.md."""

from datetime import UTC, date, datetime
from decimal import Decimal

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import Engine, Float, Numeric, inspect
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Base, Chapter, Partida, Project, TimeEntry, User

TABLAS = {"users", "projects", "chapters", "partidas", "time_entries"}


def test_migracion_deja_las_tablas_del_modelo(engine: Engine) -> None:
    # Exactamente estas: las tablas antiguas ya no están.
    assert set(inspect(engine).get_table_names()) == TABLAS | {"alembic_version"}


def test_modelos_y_migracion_no_difieren(engine: Engine) -> None:
    with engine.connect() as conn:
        ctx = MigrationContext.configure(conn, opts={"compare_server_default": True})
        assert compare_metadata(ctx, Base.metadata) == []


@pytest.mark.parametrize(
    ("tabla", "columna", "precision", "escala"),
    [
        ("users", "jornada_diaria", 4, 2),
        ("partidas", "horas_estimadas", 6, 2),
        ("time_entries", "hours", 4, 2),
    ],
)
def test_horas_son_numeric_nunca_float(
    engine: Engine, tabla: str, columna: str, precision: int, escala: int
) -> None:
    cols = {c["name"]: c["type"] for c in inspect(engine).get_columns(tabla)}
    tipo = cols[columna]
    # Float hereda de Numeric en SQLAlchemy: hay que descartarlo explícitamente.
    assert isinstance(tipo, Numeric) and not isinstance(tipo, Float)
    assert (tipo.precision, tipo.scale) == (precision, escala)


@pytest.fixture
def session(engine: Engine):
    """Sesión dentro de una transacción que se deshace al terminar."""
    with engine.connect() as conn:
        trans = conn.begin()
        with Session(bind=conn, join_transaction_mode="create_savepoint") as s:
            yield s
        trans.rollback()


def _usuario(session: Session, email: str = "ana@example.com") -> User:
    user = User(nombre="Ana", email=email, password_hash="x")
    session.add(user)
    session.flush()
    return user


def test_valores_por_defecto_de_usuario(session: Session) -> None:
    user = _usuario(session)
    session.refresh(user)

    assert user.rol == "employee"
    assert user.jornada_diaria == Decimal("8.00")
    assert user.activo is True


def test_email_unico(session: Session) -> None:
    _usuario(session)
    with pytest.raises(IntegrityError):
        _usuario(session)


def _proyecto(session: Session, nombre: str = "Web") -> Project:
    project = Project(nombre=nombre, cliente_departamento="Cliente A")
    session.add(project)
    session.flush()
    return project


def _capitulo(session: Session, project: Project, codigo: str = "1") -> Chapter:
    chapter = Chapter(project_id=project.id, codigo=codigo, descripcion="General")
    session.add(chapter)
    session.flush()
    return chapter


def _partida(session: Session, chapter: Chapter, codigo: str = "101", **extra):
    values = {"project_id": chapter.project_id, "chapter_id": chapter.id, **extra}
    partida = Partida(codigo=codigo, descripcion="Diseño", **values)
    session.add(partida)
    session.flush()
    return partida


def _imputacion(user: User, project: Project, partida: Partida, **extra) -> TimeEntry:
    return TimeEntry(
        user_id=user.id,
        project_id=project.id,
        partida_id=partida.id,
        date=date(2026, 12, 14),
        hours=Decimal("2.50"),
        **extra,
    )


def test_imputacion_exige_partida_del_mismo_proyecto(session: Session) -> None:
    user = _usuario(session)
    web, interno = _proyecto(session), _proyecto(session, "Interno")
    diseno = _partida(session, _capitulo(session, web))

    ok = _imputacion(user, web, diseno)
    session.add(ok)
    session.flush()
    session.refresh(ok)
    assert (ok.hours, ok.status) == (Decimal("2.50"), "draft")
    assert ok.created_at is not None

    session.add(_imputacion(user, interno, diseno))
    with pytest.raises(IntegrityError):
        session.flush()


def test_partida_exige_capitulo_del_mismo_proyecto(session: Session) -> None:
    web, interno = _proyecto(session), _proyecto(session, "Interno")
    capitulo = _capitulo(session, web)

    with pytest.raises(IntegrityError):
        _partida(session, capitulo, project_id=interno.id)


@pytest.mark.parametrize(
    "extra", [{"status": "otro"}, {"submitted_at": datetime(2026, 12, 14, tzinfo=UTC)}]
)
def test_estado_de_la_imputacion_coherente(session: Session, extra: dict) -> None:
    user, web = _usuario(session), _proyecto(session)
    diseno = _partida(session, _capitulo(session, web))

    session.add(_imputacion(user, web, diseno, **extra))
    with pytest.raises(IntegrityError):
        session.flush()


def test_bd_impide_proyectos_con_el_mismo_nombre(session: Session) -> None:
    _proyecto(session, "Web")
    with pytest.raises(IntegrityError):
        _proyecto(session, "WEB")


def test_codigo_de_capitulo_unico_en_su_proyecto(session: Session) -> None:
    web = _proyecto(session)
    _capitulo(session, web)
    _capitulo(session, _proyecto(session, "Otro"))  # en otro proyecto, sí
    with pytest.raises(IntegrityError):
        _capitulo(session, web)


def test_codigo_de_partida_unico_en_todo_el_proyecto(session: Session) -> None:
    web = _proyecto(session)
    uno, dos = _capitulo(session, web, "1"), _capitulo(session, web, "2")
    _partida(session, uno, "101")
    _partida(session, uno, "102")  # la descripción sí se puede repetir
    with pytest.raises(IntegrityError):
        _partida(session, dos, "101")
