"""Proyecto > Capítulo > Partida y envío por imputación.

- Cada tarea pasa a ser una partida (con el mismo id) del capítulo «00 · General»
  de su proyecto, con código 01, 02… por orden de creación.
- Cada imputación toma el estado de envío de su semana.
- `tasks` y `weekly_submissions` desaparecen: todo lo que decían está ya en
  `partidas` y en `time_entries`.

Revision ID: c41d7be0a2f6
Revises: a5e7eeb2438f
Create Date: 2026-12-22 20:30:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c41d7be0a2f6'
down_revision: Union[str, Sequence[str], None] = 'a5e7eeb2438f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Lunes ISO de la fecha de una imputación.
MONDAY = "(e.date - (EXTRACT(ISODOW FROM e.date)::int - 1))"


def _fix_sequence(table: str) -> None:
    """Tras insertar ids explícitos, la secuencia sigue desde el mayor."""
    op.execute(
        f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), "
        f"COALESCE((SELECT MAX(id) FROM {table}), 1), "
        f"EXISTS (SELECT 1 FROM {table}))"
    )


def upgrade() -> None:
    op.create_table('chapters',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('project_id', sa.Integer(), nullable=False),
    sa.Column('codigo', sa.String(length=20), nullable=False),
    sa.Column('descripcion', sa.String(length=200), nullable=False),
    sa.Column('activo', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.ForeignKeyConstraint(['project_id'], ['projects.id'], name=op.f('fk_chapters_project_id_projects')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_chapters')),
    sa.UniqueConstraint('id', 'project_id', name=op.f('uq_chapters_id_project_id')),
    sa.UniqueConstraint('project_id', 'codigo', name=op.f('uq_chapters_project_id_codigo'))
    )
    op.create_table('partidas',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('project_id', sa.Integer(), nullable=False),
    sa.Column('chapter_id', sa.Integer(), nullable=False),
    sa.Column('codigo', sa.String(length=20), nullable=False),
    sa.Column('descripcion', sa.String(length=200), nullable=False),
    sa.Column('horas_estimadas', sa.Numeric(precision=6, scale=2), nullable=True),
    sa.Column('activo', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.CheckConstraint('horas_estimadas >= 0', name=op.f('ck_partidas_horas_estimadas_no_negativas')),
    sa.ForeignKeyConstraint(['chapter_id', 'project_id'], ['chapters.id', 'chapters.project_id'], name='fk_partidas_chapter_project'),
    sa.ForeignKeyConstraint(['project_id'], ['projects.id'], name=op.f('fk_partidas_project_id_projects')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_partidas')),
    sa.UniqueConstraint('id', 'project_id', name=op.f('uq_partidas_id_project_id')),
    sa.UniqueConstraint('project_id', 'codigo', name=op.f('uq_partidas_project_id_codigo'))
    )
    op.create_index(op.f('ix_partidas_chapter_id'), 'partidas', ['chapter_id'], unique=False)

    # Tareas → partidas del capítulo «00 · General», conservando el id.
    op.execute(
        "INSERT INTO chapters (project_id, codigo, descripcion) "
        "SELECT DISTINCT project_id, '00', 'General' FROM tasks ORDER BY project_id"
    )
    op.execute(
        "INSERT INTO partidas "
        "(id, project_id, chapter_id, codigo, descripcion, horas_estimadas, activo) "
        "SELECT t.id, t.project_id, c.id, "
        "  to_char(row_number() OVER (PARTITION BY t.project_id ORDER BY t.id), 'FM9900'), "
        "  t.nombre, t.horas_estimadas, t.activo "
        "FROM tasks t JOIN chapters c ON c.project_id = t.project_id"
    )
    _fix_sequence('partidas')

    # Imputaciones: de tarea a partida (mismo id) y estado de su semana.
    op.add_column('time_entries', sa.Column('partida_id', sa.Integer(), nullable=True))
    op.add_column('time_entries', sa.Column('status', sa.String(length=20), server_default='draft', nullable=False))
    op.add_column('time_entries', sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('time_entries', sa.Column('submitted_by_id', sa.Integer(), nullable=True))
    op.execute("UPDATE time_entries SET partida_id = task_id")
    op.execute(
        "UPDATE time_entries e SET status = 'submitted', "
        "  submitted_at = w.submitted_at, submitted_by_id = w.submitted_by_id "
        "FROM weekly_submissions w "
        f"WHERE w.user_id = e.user_id AND w.week_start_date = {MONDAY} "
        "  AND w.estado = 'submitted'"
    )
    op.alter_column('time_entries', 'partida_id', nullable=False)
    op.create_check_constraint(op.f('ck_time_entries_status_valido'), 'time_entries', "status IN ('draft', 'submitted')")
    op.create_check_constraint(
        op.f('ck_time_entries_borrador_sin_envio'), 'time_entries',
        "status = 'submitted' OR (submitted_at IS NULL AND submitted_by_id IS NULL)",
    )
    op.create_foreign_key(op.f('fk_time_entries_submitted_by_id_users'), 'time_entries', 'users', ['submitted_by_id'], ['id'])
    op.create_foreign_key('fk_time_entries_partida_project', 'time_entries', 'partidas', ['partida_id', 'project_id'], ['id', 'project_id'])
    op.create_index(op.f('ix_time_entries_partida_id'), 'time_entries', ['partida_id'], unique=False)

    op.drop_index(op.f('ix_time_entries_task_id'), table_name='time_entries')
    op.drop_constraint('fk_time_entries_task_project', 'time_entries', type_='foreignkey')
    op.drop_constraint(op.f('fk_time_entries_task_id_tasks'), 'time_entries', type_='foreignkey')
    op.drop_column('time_entries', 'task_id')
    op.drop_table('weekly_submissions')
    op.drop_table('tasks')


def downgrade() -> None:
    """Vuelve a tareas y envío semanal. Se pierden los capítulos y los códigos, y
    una semana solo queda enviada si lo estaban todas sus imputaciones."""
    op.create_table('tasks',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('project_id', sa.Integer(), nullable=False),
    sa.Column('nombre', sa.String(length=120), nullable=False),
    sa.Column('horas_estimadas', sa.Numeric(precision=6, scale=2), server_default='0.00', nullable=False),
    sa.Column('activo', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.CheckConstraint('horas_estimadas >= 0', name=op.f('ck_tasks_horas_estimadas_no_negativas')),
    sa.ForeignKeyConstraint(['project_id'], ['projects.id'], name=op.f('fk_tasks_project_id_projects')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_tasks')),
    sa.UniqueConstraint('id', 'project_id', name=op.f('uq_tasks_id_project_id'))
    )
    # El nombre de tarea era único en su proyecto: los repetidos llevan su código.
    op.execute(
        "INSERT INTO tasks (id, project_id, nombre, horas_estimadas, activo) "
        "SELECT p.id, p.project_id, "
        "  CASE WHEN count(*) OVER (PARTITION BY p.project_id, lower(left(p.descripcion, 95))) > 1 "
        "    THEN left(p.descripcion, 95) || ' (' || p.codigo || ')' "
        "    ELSE left(p.descripcion, 95) END, "
        "  COALESCE(p.horas_estimadas, 0), p.activo AND c.activo "
        "FROM partidas p JOIN chapters c ON c.id = p.chapter_id"
    )
    _fix_sequence('tasks')
    op.create_index(op.f('ix_tasks_project_id'), 'tasks', ['project_id'], unique=False)
    op.create_index('uq_tasks_project_id_nombre_lower', 'tasks', ['project_id', sa.literal_column('lower(nombre)')], unique=True)
    op.create_table('weekly_submissions',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('week_start_date', sa.Date(), nullable=False),
    sa.Column('estado', sa.String(length=20), server_default='draft', nullable=False),
    sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('submitted_by_id', sa.Integer(), nullable=True),
    sa.CheckConstraint("estado IN ('draft', 'submitted')", name=op.f('ck_weekly_submissions_estado_valido')),
    sa.CheckConstraint('EXTRACT(ISODOW FROM week_start_date) = 1', name=op.f('ck_weekly_submissions_semana_empieza_en_lunes')),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_weekly_submissions_user_id_users')),
    sa.ForeignKeyConstraint(['submitted_by_id'], ['users.id'], name=op.f('fk_weekly_submissions_submitted_by_id_users')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_weekly_submissions')),
    sa.UniqueConstraint('user_id', 'week_start_date', name=op.f('uq_weekly_submissions_user_id_week_start_date'))
    )
    op.execute(
        "INSERT INTO weekly_submissions "
        "(user_id, week_start_date, estado, submitted_at, submitted_by_id) "
        f"SELECT e.user_id, {MONDAY}, 'submitted', max(e.submitted_at), max(e.submitted_by_id) "
        f"FROM time_entries e GROUP BY e.user_id, {MONDAY} "
        "HAVING bool_and(e.status = 'submitted')"
    )

    op.add_column('time_entries', sa.Column('task_id', sa.Integer(), nullable=True))
    op.execute("UPDATE time_entries SET task_id = partida_id")
    op.alter_column('time_entries', 'task_id', nullable=False)
    op.create_foreign_key(op.f('fk_time_entries_task_id_tasks'), 'time_entries', 'tasks', ['task_id'], ['id'])
    op.create_foreign_key('fk_time_entries_task_project', 'time_entries', 'tasks', ['task_id', 'project_id'], ['id', 'project_id'])
    op.create_index(op.f('ix_time_entries_task_id'), 'time_entries', ['task_id'], unique=False)

    op.drop_index(op.f('ix_time_entries_partida_id'), table_name='time_entries')
    op.drop_constraint('fk_time_entries_partida_project', 'time_entries', type_='foreignkey')
    op.drop_constraint(op.f('fk_time_entries_submitted_by_id_users'), 'time_entries', type_='foreignkey')
    op.drop_constraint(op.f('ck_time_entries_borrador_sin_envio'), 'time_entries', type_='check')
    op.drop_constraint(op.f('ck_time_entries_status_valido'), 'time_entries', type_='check')
    op.drop_column('time_entries', 'submitted_by_id')
    op.drop_column('time_entries', 'submitted_at')
    op.drop_column('time_entries', 'status')
    op.drop_column('time_entries', 'partida_id')
    op.drop_table('partidas')
    op.drop_table('chapters')
