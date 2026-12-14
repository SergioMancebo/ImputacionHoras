# Imputación de horas

Aplicación web interna para registrar e imputar horas de trabajo a proyectos y tareas. Qué hace la app: `docs/project-info.md`. Qué falta por hacer: `PLAN.md`. Normas de trabajo del agente: `AGENTS.md`.

## Piezas

- `docker-compose.yml`: solo **PostgreSQL** (volumen `pgdata` y `healthcheck`).
- `backend/`: API con **FastAPI**, SQLAlchemy 2 y migraciones con **Alembic**. Se ejecuta en local.
- `frontend/`: **Next.js** + TypeScript (App Router). Se ejecuta en local.
- `e2e/`: pruebas de extremo a extremo con **Playwright**.

## Requisitos

Docker Desktop, Python 3.12 o superior y Node.js 20 o superior.

## Cómo arrancar (PowerShell, desde la raíz del repo)

1. Configuración (solo la primera vez). Copia `.env.example` a `.env` y rellena los valores:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Base de datos:

   ```powershell
   docker compose up -d --wait
   ```

3. Backend (la primera vez, crea el entorno e instala las dependencias):

   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
   .\.venv\Scripts\alembic.exe upgrade head
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
   ```

   Comprobación: <http://localhost:8000/health> devuelve `{"status":"ok","database":"ok"}`.

4. Frontend (en otra terminal):

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

   Abre <http://localhost:3000>.

## Cómo se prueba

Backend (necesita Postgres levantado; las pruebas usan su propia BD, `<POSTGRES_DB>_test`, que se crea y migra sola):

```powershell
cd backend
.\.venv\Scripts\ruff.exe check .
.\.venv\Scripts\ruff.exe format --check .
.\.venv\Scripts\python.exe -m pytest
```

Frontend:

```powershell
cd frontend
npm run lint
```

De extremo a extremo (arranca el frontend solo si no está ya levantado):

```powershell
cd e2e
npm install
npx playwright install chromium
npx playwright test
```

## Migraciones

Tras cambiar los modelos de `backend/app/models/`:

```powershell
cd backend
.\.venv\Scripts\alembic.exe revision --autogenerate -m "descripcion del cambio"
.\.venv\Scripts\alembic.exe upgrade head
```

## Recuerda

`.env` nunca se sube a git. El push lo haces tú, después de revisar con `git status` que `.env` no aparece.
