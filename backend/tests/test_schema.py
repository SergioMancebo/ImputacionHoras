"""El esquema migrado coincide con los modelos y cumple las decisiones de PLAN.md."""

from datetime import date
from decimal import Decimal

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import Engine, Float, Numeric, inspect
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Base, Project, Task, TimeEntry, User, WeeklySubmission

TABLAS = {"users", "projects", "tasks", "weekly_submissions", "time_entries"}


def test_migracion_crea_todas_las_tablas(engine: Engine) -> None:
    assert set(inspect(engine).get_table_names()) >= TABLAS


def test_modelos_y_migracion_no_difieren(engine: Engine) -> None:
    with engine.connect() as conn:
        ctx = MigrationContext.configure(conn, opts={"compare_server_default": True})
        assert compare_metadata(ctx, Base.metadata) == []


@pytest.mark.parametrize(
    ("tabla", "columna", "precision", "escala"),
    [
        ("users", "jornada_diaria", 4, 2),
        ("tasks", "horas_estimadas", 6, 2),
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


def test_semana_debe_empezar_en_lunes(session: Session) -> None:
    user = _usuario(session)
    session.add(WeeklySubmission(user_id=user.id, week_start_date=date(2026, 12, 14)))
    session.flush()  # lunes: válido

    session.add(WeeklySubmission(user_id=user.id, week_start_date=date(2026, 12, 15)))
    with pytest.raises(IntegrityError):
        session.flush()


def test_una_sola_fila_por_usuario_y_semana(session: Session) -> None:
    user = _usuario(session)
    for _ in range(2):
        session.add(
            WeeklySubmission(user_id=user.id, week_start_date=date(2026, 12, 14))
        )
    with pytest.raises(IntegrityError):
        session.flush()


def test_imputacion_exige_tarea_del_mismo_proyecto(session: Session) -> None:
    user = _usuario(session)
    web = Project(nombre="Web", cliente_departamento="Cliente A")
    interno = Project(nombre="Interno", cliente_departamento="Empresa")
    session.add_all([web, interno])
    session.flush()
    diseno = Task(project_id=web.id, nombre="Diseño", horas_estimadas=Decimal("10"))
    session.add(diseno)
    session.flush()

    ok = TimeEntry(
        user_id=user.id,
        project_id=web.id,
        task_id=diseno.id,
        date=date(2026, 12, 14),
        hours=Decimal("2.50"),
    )
    session.add(ok)
    session.flush()
    session.refresh(ok)
    assert ok.hours == Decimal("2.50")
    assert ok.created_at is not None

    session.add(
        TimeEntry(
            user_id=user.id,
            project_id=interno.id,
            task_id=diseno.id,
            date=date(2026, 12, 14),
            hours=Decimal("1"),
        )
    )
    with pytest.raises(IntegrityError):
        session.flush()


def test_bd_impide_proyectos_con_el_mismo_nombre(session: Session) -> None:
    session.add(Project(nombre="Web", cliente_departamento="A"))
    session.flush()
    session.add(Project(nombre="WEB", cliente_departamento="B"))
    with pytest.raises(IntegrityError):
        session.flush()


def test_bd_impide_tareas_repetidas_en_un_proyecto(session: Session) -> None:
    web = Project(nombre="Web", cliente_departamento="A")
    otro = Project(nombre="Otro", cliente_departamento="B")
    session.add_all([web, otro])
    session.flush()
    session.add_all(
        [
            Task(project_id=web.id, nombre="Diseño"),
            Task(project_id=otro.id, nombre="Diseño"),
        ]
    )
    session.flush()  # mismo nombre en proyectos distintos: válido

    session.add(Task(project_id=web.id, nombre="diseño"))
    with pytest.raises(IntegrityError):
        session.flush()
