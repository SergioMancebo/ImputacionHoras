# Imputación de horas

Aplicación web interna para registrar e imputar horas de trabajo a las partidas de cada proyecto (Proyecto > Capítulo > Partida).

- Qué hace la app: `docs/project-info.md`.
- Qué está hecho y qué decisiones se tomaron: `PLAN.md`.
- Normas de trabajo del agente: `AGENTS.md`.

## Piezas

- `docker-compose.yml`: solo **PostgreSQL 17** (volumen `pgdata` y `healthcheck`).
- `backend/`: API con **FastAPI**, SQLAlchemy 2 y migraciones con **Alembic**. Se ejecuta en local, en el puerto 8000.
- `frontend/`: **Next.js** + TypeScript. Se ejecuta en local, en el puerto 3000. El navegador solo habla con Next.js. El token del backend va en una cookie `HttpOnly`, y Next.js llama al backend desde el servidor (`API_URL`). Las descargas CSV y XLSX también pasan por Next.js.
- `e2e/`: pruebas de extremo a extremo con **Playwright**.

## Requisitos

- Windows con PowerShell. En macOS o Linux los pasos son los mismos, pero el entorno virtual está en `.venv/bin/` en lugar de `.venv\Scripts\`.
- **Docker Desktop**, abierto.
- **Python 3.12** o superior.
- **Node.js 20** o superior.
- Puertos libres: 5432 (Postgres), 8000 y 3000 (desarrollo), y 8100 y 3100 (pruebas e2e).

## Arrancar desde cero

Todos los comandos se lanzan desde la raíz del repositorio, salvo que se indique otra carpeta.

### 1. Configuración (solo la primera vez)

```powershell
Copy-Item .env.example .env
```

Abre `.env` y rellena cada valor. `.env.example` explica qué es cada uno. Una configuración típica de desarrollo:

- `POSTGRES_USER`, `POSTGRES_PASSWORD` y `POSTGRES_DB`: usuario, contraseña y nombre de la base de datos que quieras, por ejemplo `imputacion`.
- `POSTGRES_HOST=localhost` y `POSTGRES_PORT=5432`.
- `DATABASE_URL=postgresql+psycopg://USUARIO:CONTRASEÑA@localhost:5432/BD`, con los tres valores de arriba.
- `TEST_DATABASE_URL`: déjalo vacío. Las pruebas usan `<BD>_test`.
- `JWT_SECRET`: una cadena larga y aleatoria. Puedes generarla con:

  ```powershell
  -join ((1..48) | ForEach-Object { '{0:x}' -f (Get-Random -Maximum 16) })
  ```

- `JWT_EXPIRE_MINUTES=480`.
- `ADMIN_EMAIL` y `ADMIN_PASSWORD`: el primer administrador, por ejemplo `admin@example.com` y una contraseña inventada.
- `SEED_PASSWORD`: la contraseña de los empleados de prueba.
- `APP_TIMEZONE=Europe/Madrid`.
- `CORS_ORIGINS=http://localhost:3000`.
- `API_URL=http://localhost:8000`.

`.env` nunca se sube a git.

### 2. Base de datos

```powershell
docker compose up -d --wait
```

### 3. Backend

La primera vez, crea el entorno virtual, instala las dependencias y aplica las migraciones:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\alembic.exe upgrade head
```

Datos de prueba (opcional). Se puede lanzar varias veces sin duplicar nada:

```powershell
.\.venv\Scripts\python.exe -m app.seed
```

Crea 3 proyectos pequeños, una «Obra de ejemplo» inventada con 3 capítulos y 5 partidas (de `backend/app/seed_data/estructura-ejemplo.xlsx`) y los empleados `ana@example.com` y `luis@example.com`, con la contraseña `SEED_PASSWORD` de `.env`.

Los Excel reales van en `Documentacion/`, que git ignora porque el repo es público. Para cargar la estructura de una obra desde un Excel con dos columnas, código y descripción (los códigos hasta 99 son capítulos y, debajo de cada uno, van sus partidas):

```powershell
.\.venv\Scripts\python.exe -m app.import_estructura "..\Documentacion\estructura.xlsx" --proyecto "Nombre de la obra" --cliente "Cliente"
```

Se puede repetir: añade lo nuevo y actualiza descripciones, sin duplicar ni borrar nada y sin tocar horas estimadas ni estados.

Arranca la API:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Comprobación: <http://localhost:8000/health> devuelve `{"status":"ok","database":"ok"}`. Al arrancar, si no hay ningún admin, se crea con `ADMIN_EMAIL` y `ADMIN_PASSWORD` de `.env`.

### 4. Frontend (en otra terminal)

```powershell
cd frontend
npm install
npm run dev
```

Abre <http://localhost:3000>.

### 5. Credenciales de prueba

| Quién | Email | Contraseña |
|---|---|---|
| Administrador | `ADMIN_EMAIL` de `.env` | `ADMIN_PASSWORD` de `.env` |
| Empleados (si lanzaste el seed) | `ana@example.com`, `luis@example.com` | `SEED_PASSWORD` de `.env` |

Qué puede hacer cada uno:

- **Empleado:**
  - **Inicio:** la matriz de su semana. Se guarda sola al salir de cada celda; se envían solo las imputaciones marcadas.
  - **Resumen:** totales semanales y mensuales.
- **Administrador:** además de lo anterior,
  - **Proyectos:** gestión del catálogo: proyectos, capítulos y partidas.
  - **Usuarios:** gestión del equipo.
  - **Envíos:** imputaciones pendientes y enviadas de todo el equipo; enviar las seleccionadas en nombre de alguien o devolverlas a borrador.
  - **Imputaciones:** filtros, consumidas frente a estimadas y descargas CSV y XLSX.

## Cómo se prueba

Todo necesita Postgres levantado (`docker compose up -d --wait`).

Backend. Las pruebas usan su propia base de datos, `<POSTGRES_DB>_test`, que se crea y se migra sola:

```powershell
cd backend
.\.venv\Scripts\ruff.exe check .
.\.venv\Scripts\ruff.exe format --check .
.\.venv\Scripts\python.exe -m pytest
```

Frontend: linter, pruebas unitarias con el runner de Node y compilación:

```powershell
cd frontend
npm run lint
npm test
npm run build
```

De extremo a extremo. Playwright levanta su propio entorno, separado del de desarrollo:

- un backend en el puerto 8100 contra la base de datos `<POSTGRES_DB>_e2e`, que se borra y se migra en cada ejecución;
- el frontend compilado, en el puerto 3100.

No hace falta parar los servidores de desarrollo. La primera vez:

```powershell
cd e2e
npm install
npx playwright install chromium
```

Y para lanzar las pruebas:

```powershell
cd e2e
npx playwright test
```

Para ver el informe de la última ejecución: `npx playwright show-report`.

## Parar todo

Detén el backend y el frontend con `Ctrl+C` en sus terminales. Si se arrancaron en segundo plano, este comando para lo que esté escuchando en los puertos 3000 y 8000:

```powershell
Get-NetTCPConnection -LocalPort 3000,8000 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

Parar Postgres sin perder los datos:

```powershell
docker compose stop
```

Para borrar también los datos, usa `docker compose down -v`: elimina el volumen `pgdata` y no se puede deshacer.

## Migraciones

Tras cambiar los modelos de `backend/app/models/`:

```powershell
cd backend
.\.venv\Scripts\alembic.exe revision --autogenerate -m "descripcion del cambio"
.\.venv\Scripts\alembic.exe upgrade head
```

## Recuerda

`.env` nunca se sube a git. El push lo haces tú, después de comprobar con `git status` que `.env` no aparece.
