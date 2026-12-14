"""Traducción de los errores de negocio a respuestas HTTP."""

from fastapi import HTTPException, status

from app.services import errors

_CODES = {
    errors.NotFoundError: status.HTTP_404_NOT_FOUND,
    errors.ConflictError: status.HTTP_409_CONFLICT,
    errors.InvalidEntryError: status.HTTP_422_UNPROCESSABLE_CONTENT,
}


def http_error(exc: errors.EntryError) -> HTTPException:
    return HTTPException(_CODES[type(exc)], str(exc))
