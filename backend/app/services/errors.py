"""Errores de negocio con un mensaje para mostrar al usuario.

Los routers los traducen a HTTP: 422 datos que no valen, 409 choque con el
estado actual y 404 lo que no existe (o no es del usuario).
"""


class EntryError(Exception):
    """Error de negocio con un mensaje para mostrar al usuario."""


class InvalidEntryError(EntryError):
    """Datos que no tienen sentido (422)."""


class ConflictError(EntryError):
    """La operación choca con el estado actual (409)."""


class NotFoundError(EntryError):
    pass
