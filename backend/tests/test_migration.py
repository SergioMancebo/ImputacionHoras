"""La migración a capítulos y partidas conserva los datos que ya había."""

from collections.abc import Iterator

import pytest
from alembic import command
from sqlalchemy import Engine, make_url, text

from app.db import make_engine
from app.db_admin import alembic_config, drop_database, ensure_database_exists
from tests.conftest import TEST_DATABASE_URL

OLD = "a5e7eeb2438f"
NEW = "c41d7be0a2f6"

# Dos proyectos con tareas y uno sin ellas; ids con huecos, como en una BD usada.
DATA = """
INSERT INTO users (id, nombre, email, password_hash, rol) VALUES
  (1, 'Ana', 'ana@example.com', 'x', 'employee'),
  (2, 'Luis', 'luis@example.com', 'x', 'employee'),
  (3, 'Admin', 'admin@example.com', 'x', 'admin');
INSERT INTO projects (id, nombre, cliente_departamento, activo) VALUES
  (1, 'Web', 'A', true), (2, 'App', 'B', false), (3, 'Vacío', 'C', true);
INSERT INTO tasks (id, project_id, nombre, horas_estimadas, activo) VALUES
  (1, 1, 'Diseño', 40, true), (4, 1, 'Desarrollo', 0, false),
  (7, 2, 'Diseño', 12.5, true);
INSERT INTO weekly_submissions
  (user_id, week_start_date, estado, submitted_at, submitted_by_id) VALUES
  (1, '2026-12-07', 'submitted', '2026-12-13 10:00+00', 3),
  (1, '2026-12-14', 'draft', NULL, NULL);
INSERT INTO time_entries
  (id, user_id, project_id, task_id, date, hours, description) VALUES
  (1, 1, 1, 1, '2026-12-07', 3, 'lunes enviado'),
  (2, 1, 1, 4, '2026-12-13', 2.25, 'domingo enviado'),
  (3, 1, 2, 7, '2026-12-14', 1, 'semana en borrador'),
  (5, 1, 1, 1, '2026-12-06', 4, 'domingo sin fila de semana'),
  (9, 2, 1, 1, '2026-12-07', 5, 'otro usuario');
"""


@pytest.fixture
def old_db() -> Iterator[tuple[Engine, object]]:
    """BD propia en la revisión anterior, con datos."""
    base = make_url(TEST_DATABASE_URL)
    name = base.database.removesuffix("_test") + "_migra_test"
    url = base.set(database=name).render_as_string(hide_password=False)
    drop_database(url)
    ensure_database_exists(url)
    config = alembic_config(url)
    command.upgrade(config, OLD)
    engine = make_engine(url)
    with engine.begin() as conn:
        conn.execute(text(DATA))
    yield engine, config
    engine.dispose()
    drop_database(url)


def rows(engine: Engine, sql: str) -> list[tuple]:
    with engine.connect() as conn:
        return [tuple(str(v) for v in row) for row in conn.execute(text(sql))]


def test_tareas_e_imputaciones_pasan_a_la_jerarquia_nueva(old_db) -> None:
    engine, config = old_db
    command.upgrade(config, NEW)

    assert rows(
        engine,
        "SELECT p.id, p.project_id, c.codigo, c.descripcion, p.codigo, "
        "p.descripcion, p.horas_estimadas, p.activo FROM partidas p "
        "JOIN chapters c ON c.id = p.chapter_id ORDER BY p.id",
    ) == [
        ("1", "1", "00", "General", "01", "Diseño", "40.00", "True"),
        ("4", "1", "00", "General", "02", "Desarrollo", "0.00", "False"),
        ("7", "2", "00", "General", "01", "Diseño", "12.50", "True"),
    ]
    entries = rows(
        engine,
        "SELECT id, project_id, partida_id, hours, description, status, "
        "submitted_by_id, submitted_at IS NOT NULL FROM time_entries ORDER BY id",
    )
    enviada, borrador = ("submitted", "3", "True"), ("draft", "None", "False")
    assert entries == [
        ("1", "1", "1", "3.00", "lunes enviado", *enviada),
        ("2", "1", "4", "2.25", "domingo enviado", *enviada),
        ("3", "2", "7", "1.00", "semana en borrador", *borrador),
        ("5", "1", "1", "4.00", "domingo sin fila de semana", *borrador),
        ("9", "1", "1", "5.00", "otro usuario", *borrador),
    ]
    # Las altas posteriores no chocan con los ids conservados.
    assert rows(engine, "SELECT nextval('partidas_id_seq')") == [("8",)]


def test_se_puede_volver_atras_sin_perder_imputaciones(old_db) -> None:
    engine, config = old_db
    command.upgrade(config, NEW)
    with engine.begin() as conn:
        # Descripción repetida: válida ahora, no como nombre de tarea.
        conn.execute(
            text(
                "INSERT INTO partidas (project_id, chapter_id, codigo, descripcion) "
                "SELECT project_id, chapter_id, '03', 'DISEÑO' FROM partidas "
                "WHERE id = 1"
            )
        )

    command.downgrade(config, OLD)

    assert rows(engine, "SELECT id, nombre FROM tasks ORDER BY id") == [
        ("1", "Diseño (01)"),
        ("4", "Desarrollo"),
        ("7", "Diseño"),
        ("8", "DISEÑO (03)"),
    ]
    assert rows(engine, "SELECT id, task_id, hours FROM time_entries ORDER BY id") == [
        ("1", "1", "3.00"),
        ("2", "4", "2.25"),
        ("3", "7", "1.00"),
        ("5", "1", "4.00"),
        ("9", "1", "5.00"),
    ]
    assert rows(
        engine,
        "SELECT user_id, week_start_date, estado, submitted_by_id "
        "FROM weekly_submissions",
    ) == [("1", "2026-12-07", "submitted", "3")]
