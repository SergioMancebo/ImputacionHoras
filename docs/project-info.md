# Información del proyecto

## Qué es
Una aplicación web interna para que los empleados de la empresa registren e imputen sus horas de trabajo a proyectos y tareas, y para que los administradores las revisen y exporten. Imputar un día completo debe llevar menos de 30 segundos.

## Para quién
- **Empleados:** necesitan apuntar rápido qué horas han dedicado a cada proyecto y tarea, y ver si cumplen su jornada.
- **Administradores:** necesitan mantener el catálogo de proyectos, tareas y usuarios, controlar las horas de todo el equipo y sacar los datos para facturación o control interno.

Unos 100 usuarios como máximo. La interfaz está solo en español.

## Funciones

**Empleado**
- Iniciar sesión con email y contraseña.
- Imputar horas: fecha, proyecto, tarea, horas y una descripción breve.
- Vista principal semanal (lunes a domingo) con el total de cada día y de la semana frente a su jornada y un indicador visual: por debajo, completa o por encima.
- Editar y borrar sus registros mientras la semana está en borrador.
- Enviar la semana. Una vez enviada, sus registros quedan bloqueados.
- Consultar su resumen semanal y mensual de horas, por proyecto y tarea.

**Administrador** (también puede imputar sus propias horas, como un empleado)
- Dar de alta usuarios, editarlos (nombre, email, rol, jornada) y activarlos o desactivarlos. No hay registro público.
- Crear y editar proyectos y sus tareas (con horas estimadas por tarea), y activarlos o desactivarlos.
- Ver las horas de todo el equipo, con filtros por fechas, usuario, proyecto y tarea.
- Ver las semanas pendientes de enviar de todo el equipo (con sus horas frente a la jornada semanal) y enviarlas en nombre de un empleado.
- Devolver a borrador una semana enviada para que el empleado la corrija.
- Ver las horas consumidas frente a las estimadas, por proyecto y desglosadas por tarea.
- Exportar a CSV y XLSX con los mismos filtros (fecha, usuario, email, proyecto, cliente/departamento, tarea, horas, descripción y estado de la semana).

**Reglas de negocio**
- Cada imputación va obligatoriamente a un **proyecto + tarea**. Cada tarea pertenece a un único proyecto (relación 1 a N; no se comparten).
- Solo se pueden crear imputaciones en proyectos y tareas **activos**. Si se desactivan después, los registros existentes se pueden seguir editando o borrando mientras la semana esté en borrador.
- Las horas van en tramos de **0,25 h**, mayores que 0. El total de un día no puede pasar de **24 h**.
- Si el total del día supera la jornada del usuario, se avisa, pero se permite guardar.
- No se pueden imputar fechas futuras.
- Envío **por semana**: hasta que se envía, los registros son un borrador editable. Al enviarla, el empleado ya no puede editarlos ni borrarlos. La envía el propio usuario o un administrador en su nombre, y solo un administrador puede devolverla a borrador.
- Cada usuario tiene su **jornada diaria** (8 h por defecto). No hay calendario de festivos en la primera versión.
- El resumen semanal va de lunes a domingo. El mensual suma todas las imputaciones del mes, estén en borrador o enviadas.
- Las horas estimadas de un proyecto son la suma de las de sus tareas.
- Un usuario desactivado no puede iniciar sesión, pero sus horas se conservan.

## Fuera de alcance
- Funciones con inteligencia artificial.
- Registro público de usuarios, inicio de sesión con Google o Microsoft y recuperación de contraseña por email (en la primera versión, la restablece el administrador).
- Rol de manager con equipo propio: hay un solo rol de administrador que ve a todos.
- Calendario de festivos, vacaciones y ausencias.
- Facturación, tarifas e importes: solo se exportan horas.
- Aplicación móvil nativa y otros idiomas.
- Cronómetro en tiempo real: las horas se escriben a mano.

## Tecnología
- **Frontend:** Next.js con TypeScript.
- **Backend:** API en Python con FastAPI y SQLAlchemy.
- **Base de datos:** PostgreSQL en Docker. Migraciones con Alembic, gestionadas desde el backend. Las horas se guardan como `NUMERIC`, nunca `FLOAT`.
- **Autenticación:** propia en el backend, con JWT y contraseñas hasheadas guardadas en Postgres. La sesión se guarda en Next.js en cookies `HttpOnly`.
- **Exportación:** CSV y XLSX generados en el backend.
- **Ejecución:** `docker-compose` levanta solo Postgres. El backend y el frontend se ejecutan en local. Más adelante se desplegará en un servidor, VPS o plataforma de contenedores Docker, siempre con permiso explícito.

## Cómo se arranca
1. Copiar `.env.example` a `.env` y rellenar los valores.
2. `docker compose up -d` levanta Postgres.
3. En `backend/`: aplicar las migraciones (`alembic upgrade head`) y arrancar FastAPI. Si no hay ningún admin, se crea al arrancar con `ADMIN_EMAIL` y `ADMIN_PASSWORD` de `.env`.
4. Opcional: `python -m app.seed` carga proyectos, tareas y 2 empleados de prueba.
5. En `frontend/`: arrancar Next.js y abrir `http://localhost:3000`.

## Datos y claves

**Datos**
- **Usuarios:** nombre, email (único), contraseña hasheada, rol (Empleado / Admin), estado (activo / inactivo), jornada diaria en horas (8 por defecto).
- **Proyectos:** nombre, cliente o departamento, estado (activo / inactivo). Sus horas estimadas se calculan sumando las de sus tareas.
- **Tareas:** proyecto al que pertenecen, nombre, horas estimadas, estado (activa / inactiva).
- **Imputaciones:** usuario, proyecto, tarea, fecha, horas (por ejemplo 2,5) y descripción.
- **Semanas enviadas:** usuario, semana, estado (borrador / enviada), fecha de envío y quién la envió (el usuario o un administrador).

Los datos de prueba son siempre inventados. Nunca datos reales de empleados en el código ni en git.

**Claves** (solo los nombres; los valores van en `.env`)
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`
- `JWT_SECRET`, `JWT_EXPIRE_MINUTES`
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` (para crear el primer administrador)

## Cómo se prueba
- **Backend:** pruebas con pytest contra una base de datos Postgres de pruebas.
- **Frontend:** pruebas de componentes.
- **Linter:** `ruff` en el backend y `eslint` en el frontend.
- **De extremo a extremo:** Playwright en `e2e/`, contra el backend y el frontend en local y Postgres en Docker.

**Casos concretos con su resultado esperado**
- Ana (jornada de 8 h) imputa el lunes 2,5 h a «Web cliente A / Diseño», 3 h a «Web cliente A / Desarrollo» y 2,5 h a «Interno / Reuniones» → el lunes muestra **8 / 8 h** como completo.
- Ana imputa 2,3 h → se rechaza porque no es múltiplo de 0,25 h.
- Ana añade 1 h más el lunes (9 h en total) → se guarda con un aviso de que supera la jornada.
- Ana intenta imputar mañana → se rechaza por ser una fecha futura.
- Ana envía la semana e intenta editar el registro de 2,5 h → se rechaza. El admin la devuelve a borrador y Ana ya puede editarlo.
- El admin desactiva la tarea «Diseño» → deja de aparecer al imputar, pero las horas ya imputadas siguen en los informes y Ana puede editarlas mientras la semana esté en borrador.
- El admin exporta la semana filtrando por «Web cliente A» → el CSV y el XLSX tienen 2 filas, con las columnas usuario, fecha, proyecto, tarea, horas y descripción, y suman 5,5 h.
- Un usuario desactivado intenta iniciar sesión → se rechaza.
