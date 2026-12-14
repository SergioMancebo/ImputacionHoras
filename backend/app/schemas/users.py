from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints

from app.models import UserRole

Nombre = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
Password = Annotated[str, Field(min_length=8, max_length=128)]
Jornada = Annotated[Decimal, Field(gt=0, le=24, max_digits=4, decimal_places=2)]


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    email: str
    rol: UserRole
    jornada_diaria: Decimal
    activo: bool


class UserCreate(BaseModel):
    nombre: Nombre
    email: EmailStr
    password: Password
    rol: UserRole = UserRole.EMPLOYEE
    jornada_diaria: Jornada = Decimal("8.00")


class UserUpdate(BaseModel):
    """Solo se cambian los campos que se envían."""

    nombre: Nombre | None = None
    email: EmailStr | None = None
    password: Password | None = None
    rol: UserRole | None = None
    jornada_diaria: Jornada | None = None
    activo: bool | None = None


class LoginIn(BaseModel):
    email: str
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut
