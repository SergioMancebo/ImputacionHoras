"""Envío de imputaciones concretas y devolución a borrador.

- Se envía solo lo que se indica por id; el resto sigue en borrador.
- Todo o nada: si un id no existe, no es del usuario o no está en el estado de
  partida, no cambia ninguna.
- Se bloquea la fila de cada dueño, como al imputar: una edición no puede
  colarse a mitad de un envío. Con varios dueños, siempre en el mismo orden,
  para que dos envíos a la vez no se bloqueen entre sí.
- Se guarda quién envió: el dueño o un admin en su nombre. Devolver a borrador
  (solo admin) vacía la fecha y el autor del envío.
"""

from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import EntryStatus, TimeEntry, User
from app.schemas.time_entries import StatusChangeOut
from app.services.errors import ConflictError, NotFoundError
from app.services.time_entries import lock_user


def _lock_entries(db: Session, ids: list[int], owner: User | None) -> list[TimeEntry]:
    """Imputaciones pedidas, con sus dueños ya bloqueados. `owner` limita a las
    suyas; las de otros se tratan como si no existieran."""
    wanted = set(ids)
    if owner is not None:
        user_ids = [owner.id]
    else:
        owners = select(TimeEntry.user_id).where(TimeEntry.id.in_(wanted)).distinct()
        user_ids = sorted(db.scalars(owners))
    for user_id in user_ids:
        lock_user(db, user_id)
    query = (
        select(TimeEntry)
        .where(TimeEntry.id.in_(wanted), TimeEntry.user_id.in_(user_ids))
        .order_by(TimeEntry.id)
        # Tras el bloqueo hay que leer lo que haya guardado otra petición.
        .execution_options(populate_existing=True)
    )
    entries = list(db.scalars(query))
    if len(entries) != len(wanted):
        raise NotFoundError("Alguna de las imputaciones ya no existe")
    return entries


def _finish(db: Session, entries: list[TimeEntry]) -> StatusChangeOut:
    result = StatusChangeOut(
        ids=[e.id for e in entries],
        status=entries[0].status,
        submitted_at=entries[0].submitted_at,
        hours=sum((e.hours for e in entries), Decimal("0.00")),
    )
    db.commit()
    return result


def submit_entries(
    db: Session, by: User, ids: list[int], *, any_user: bool = False
) -> StatusChangeOut:
    """Envía esas imputaciones. Con `any_user` (admin) pueden ser de cualquiera."""
    entries = _lock_entries(db, ids, None if any_user else by)
    if any(e.status == EntryStatus.SUBMITTED for e in entries):
        raise ConflictError("Alguna de las imputaciones ya está enviada")
    now = datetime.now(UTC)
    for entry in entries:
        entry.status = EntryStatus.SUBMITTED.value
        entry.submitted_at = now
        entry.submitted_by_id = by.id
    return _finish(db, entries)


def reopen_entries(db: Session, ids: list[int]) -> StatusChangeOut:
    """El admin devuelve a borrador esas imputaciones, de cualquier usuario."""
    entries = _lock_entries(db, ids, None)
    if any(e.status != EntryStatus.SUBMITTED for e in entries):
        raise ConflictError("Alguna de las imputaciones no está enviada")
    for entry in entries:
        entry.status = EntryStatus.DRAFT.value
        entry.submitted_at = None
        entry.submitted_by_id = None
    return _finish(db, entries)
