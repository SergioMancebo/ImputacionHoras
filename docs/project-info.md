# Información del proyecto

## Qué es
Una aplicación web interna para que los empleados de la empresa registren e imputen sus horas de trabajo a las partidas de cada proyecto, y para que los administradores las revisen y exporten. Imputar un día completo debe llevar menos de 30 segundos.

## Para quién
- **Empleados:** necesitan apuntar rápido qué horas han dedicado a cada partida, y ver si cumplen su jornada.
- **Administradores:** necesitan mantener el catálogo de proyectos, capítulos y partidas y los usuarios, controlar las horas de todo el equipo y sacar los datos para facturación o control interno.

Unos 100 usuarios como máximo. La interfaz está solo en español.

## Funciones

**Empleado**
- Iniciar sesión con email y contraseña.
- Imputar horas en una **matriz semanal**: una fila por partida, agrupadas por proyecto con su subtotal, y una columna por día. Cada celda se guarda sola al salir de ella y puede llevar una nota breve.
- Puede haber varias imputaciones de la misma partida en el mismo día. La celda muestra la suma y su detalle las enseña una a una, cada una con su nota.
- Totales de cada día y de la semana frente a su jornada, con un indicador visual: por debajo, completa o por encima.
- Editar y borrar sus imputaciones mientras están en borrador.
- Enviar **solo las imputaciones que selecciona** (por celda, fila, proyecto o semana). Las enviadas quedan bloqueadas y el resto sigue en borrador.
- Consultar su resumen semanal y mensual de horas, por proyecto, capítulo y partida, separando enviadas y borrador.

**Administrador** (también puede imputar sus propias horas, como un empleado)
- Dar de alta usuarios, editarlos (nombre, email, rol, jornada) y activarlos o desactivarlos. No hay registro público.
- Crear y editar proyectos, sus capítulos y sus partidas (con horas estimadas opcionales por partida), y activarlos o desactivarlos.
- Importar la estructura de una obra (capítulos y partidas) desde un Excel, por línea de comandos.
- Ver las horas de todo el equipo, con filtros por fechas, usuario, proyecto, capítulo, partida y estado.
- Ver las imputaciones pendientes de enviar de todo el equipo y enviar las que seleccione en nombre del empleado.
- Devolver a borrador las imputaciones enviadas que seleccione, para que el empleado las corrija.
- Ver las horas consumidas frente a las estimadas, por proyecto, capítulo y partida.
- Exportar a CSV y XLSX con los mismos filtros (fecha, usuario, email, proyecto, cliente/departamento, código y descripción del capítulo, código y descripción de la partida, horas, descripción y estado).

**Reglas de negocio**
- Cada imputación va obligatoriamente a una **partida**. Jerarquía: **Proyecto > Capítulo > Partida**. Cada capítulo pertenece a un proyecto y cada partida a un capítulo. Los códigos no se repiten dentro del proyecto.
- Solo se pueden crear imputaciones en partidas **activas** de capítulos y proyectos activos. Si se desactivan después, las imputaciones existentes se pueden seguir editando o borrando mientras estén en borrador.
- Las horas van en tramos de **0,25 h** (enteros, ,25, ,50 o ,75), mayores que 0, escritas con coma o con punto. El total de un día no puede pasar de **24 h**.
- Si el total del día supera la jornada del usuario, se avisa, pero se permite guardar.
- Se puede imputar en cualquier fecha, también futura.
- Envío **por imputación**: cada una está en borrador o enviada. Solo se envían las seleccionadas. Una vez enviada, el empleado ya no puede editarla ni borrarla. La envía el propio usuario o un administrador en su nombre, y solo un administrador puede devolverla a borrador. Una semana con unas enviadas y otras no se muestra como «Enviada en parte».
- Cada usuario tiene su **jornada diaria** (8 h por defecto). No hay calendario de festivos en la primera versión.
- El resumen semanal va de lunes a domingo. El mensual suma todas las imputaciones del mes, estén en borrador o enviadas.
- Las horas estimadas de un proyecto son la suma de las de sus partidas. Una partida puede no tener estimación.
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
4. Opcional: `python -m app.seed` carga proyectos (uno de ellos, una obra de ejemplo inventada) y 2 empleados de prueba.
5. En `frontend/`: arrancar Next.js y abrir `http://localhost:3000`.

## Datos y claves

**Datos**
- **Usuarios:** nombre, email (único), contraseña hasheada, rol (Empleado / Admin), estado (activo / inactivo), jornada diaria en horas (8 por defecto).
- **Proyectos:** nombre, cliente o departamento, estado (activo / inactivo). Sus horas estimadas se calculan sumando las de sus partidas.
- **Capítulos:** proyecto, código, descripción, estado (activo / inactivo).
- **Partidas:** capítulo, código, descripción, horas estimadas (opcionales), estado (activa / inactiva).
- **Imputaciones:** usuario, partida, fecha, horas (por ejemplo 2,5), descripción (la nota), estado (borrador / enviada), fecha de envío y quién la envió (el usuario o un administrador).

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
- Ana escribe «2.5» o «2,5» → se guardan 2,5 h en los dos casos.
- Ana imputa 8 h mañana → se guardan.
- Ana selecciona solo las 2,5 h de «Diseño» y las envía → quedan bloqueadas y las otras dos siguen en borrador. El admin las devuelve a borrador y Ana ya puede editarlas.
- El admin desactiva la partida «Diseño» → deja de aparecer al imputar, pero las horas ya imputadas siguen en los informes y Ana puede editarlas mientras estén en borrador.
- El admin exporta la semana filtrando por «Web cliente A» → el CSV y el XLSX tienen 2 filas, con las columnas usuario, fecha, proyecto, capítulo, partida, horas, descripción y estado, y suman 5,5 h.
- Un usuario desactivado intenta iniciar sesión → se rechaza.
