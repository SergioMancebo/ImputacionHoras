# Plan

El agente trabaja una fase cada vez y marca las casillas al cerrarla.

Cada fase termina con sus pruebas automáticas pasando (`pytest`, `ruff`, `eslint` y `playwright` cuando aplique), este archivo actualizado y un commit local limpio.

## Decisiones de arquitectura y negocio cerradas

> La **Fase 6** cambia varias de estas decisiones y de las fases 2 a 5: las tareas pasan a ser partidas dentro de capítulos, el envío es por imputación y no por semana, y se admiten fechas futuras. Donde se contradigan, vale la Fase 6.

1. **Entorno:** `docker-compose.yml` levanta solo **PostgreSQL** (volumen persistente y `healthcheck`). El backend (`backend/`, FastAPI) y el frontend (`frontend/`, Next.js + TypeScript) se ejecutan en local, conectados al Postgres de Docker mediante `.env` (`.env.example` en el repo). Playwright corre en `e2e/` contra los servidores locales.
2. **Modelo de datos:** las horas son `NUMERIC`, nunca `FLOAT`.
   - `users`: id, nombre, email único, password_hash, rol (`admin` | `employee`), jornada_diaria (`NUMERIC(4,2)`, por defecto `8.00`), activo (`bool`).
   - `projects`: id, nombre, cliente_departamento, activo (`bool`).
   - `tasks`: id, project_id (1 proyecto → N tareas propias), nombre, horas_estimadas (`NUMERIC(6,2)`), activo (`bool`). Las horas estimadas de un proyecto son siempre la **suma calculada** de las de sus tareas.
   - `weekly_submissions`: id, user_id, week_start_date (`DATE`, siempre lunes ISO), estado (`draft` | `submitted`), submitted_at.
   - `time_entries`: id, user_id, project_id, task_id, date (`DATE`), hours (`NUMERIC(4,2)`), description, created_at.
3. **Primer admin y seed:**
   - Al arrancar FastAPI, si no existe ningún `admin`, se crea con `ADMIN_EMAIL` y `ADMIN_PASSWORD` de `.env`.
   - Seed determinista (`python -m app.seed`) con 2-3 proyectos, sus tareas con horas estimadas y 2 empleados de prueba.
4. **Reglas de negocio en el backend:**
   - **Imputaciones:** tramos exactos de `0.25` h (`hours * 4` entero), mínimo `0.25` h, máximo `24.00` h sumadas por usuario en un día natural, y nada en fechas futuras (`date > fecha_actual_local`).
   - **Estado de semana:** cada `POST`, `PUT` o `DELETE` en `time_entries` comprueba en base de datos que la semana de esa fecha no esté `submitted`. Si lo está, devuelve `403/409`.
   - **Proyectos y tareas desactivados:** no admiten nuevas imputaciones (`POST`) ni aparecen en los desplegables. Si la semana está en `draft`, sí se pueden editar o borrar registros existentes vinculados a ellos.
   - **Resúmenes:** el semanal agrupa de lunes a domingo; el mensual suma todas las imputaciones con fecha dentro del mes, estén en `draft` o `submitted`.
   - **Autenticación:** email y contraseña, JWT con expiración controlada y sesión guardada de forma segura en Next.js (cookies `HttpOnly` o equivalente, sin exponer secretos).

## Fase 0 · Esqueleto, BD y migraciones

**Objetivo:** las tres piezas funcionan juntas: Postgres en Docker, backend con el modelo de datos migrado y frontend con su primera pantalla.

**Tareas:**
- [x] Estructura `backend/`, `frontend/`, `e2e/`, `docker-compose.yml` (Postgres) y `.env.example`.
- [x] Modelos SQLAlchemy completos y migración inicial de Alembic aplicada.
- [x] Endpoint `/health` que verifica la conexión real a Postgres.
- [x] Pantalla inicial en Next.js con el título «Imputación de horas».

**Pruebas:**
- `pytest` valida `/health` contra Postgres.
- `playwright` valida que el frontend muestra el título.
- `ruff` y `eslint` pasan sin errores.

**Hecho cuando:** Postgres arranca con Docker, la migración se aplica, `/health` responde OK, la página muestra el título y todas las pruebas pasan.

**Estado:** ✅ cerrada el 2026-12-14. `ruff` y `eslint` sin errores ni avisos, 13 pruebas de `pytest` y 1 de `playwright` en verde.

## Fase 1 · Autenticación, primer admin y gestión de usuarios

**Objetivo:** solo entran usuarios dados de alta, y cada rol ve lo suyo.

**Tareas:**
- [x] Creación automática del primer admin desde `.env`.
- [x] Endpoint de login (JWT) y middleware de roles (`admin` / `employee`).
- [x] Protección de rutas en Next.js.
- [x] API y pantalla de gestión de usuarios (solo admin): crear, editar rol y jornada diaria, activar/desactivar.
- [x] Script `seed`.

**Pruebas:**
- `pytest`: login válido e inválido, creación del admin desde `.env` y permisos por rol.
- `playwright`: flujo de login y alta de un empleado desde el panel admin.

**Hecho cuando:** el admin entra, da de alta un empleado, ese empleado entra y no accede a lo de admin.

**Estado:** ✅ cerrada el 2026-12-14. `ruff` y `eslint` sin errores ni avisos, 54 pruebas de `pytest`, 8 unitarias del frontend (`npm test`), `npm run build` correcto y 7 de `playwright` en verde.

## Fase 2 · Catálogo de proyectos y tareas

**Objetivo:** el admin mantiene el catálogo donde se imputa.

**Tareas:**
- [x] API y pantallas de admin para crear, editar y activar/desactivar proyectos y sus tareas, con horas estimadas por tarea.
- [x] Total estimado del proyecto mostrado como suma de sus tareas.

**Pruebas:**
- `pytest`: cálculo de la suma de horas estimadas y que cada tarea pertenece solo a su proyecto.
- `playwright`: crear un proyecto con dos tareas y desactivar una.

**Hecho cuando:** el admin gestiona proyectos y tareas, y el total estimado cuadra.

**Decisiones:**
- El total estimado del proyecto incluye las tareas inactivas, porque el trabajo estimado no desaparece al desactivarlas. Si hay inactivas, se muestra aparte el total de las activas.
- Nombres sin repetir, sin distinguir mayúsculas: no hay dos proyectos con el mismo nombre ni dos tareas con el mismo nombre dentro de un proyecto. En proyectos distintos sí se puede repetir el nombre de una tarea. Lo impiden la API (409) y un índice único en la BD.
- Una tarea no puede cambiar de proyecto: la API rechaza `project_id` al editar (422).
- `GET /catalog` (cualquier usuario con sesión) devuelve solo los proyectos activos con sus tareas activas, para los desplegables de la Fase 3.

**Estado:** ✅ cerrada el 2026-12-14. `ruff` y `eslint` sin errores ni avisos, 80 pruebas de `pytest`, 12 unitarias del frontend, `npm run build` correcto y 10 de `playwright` en verde.

## Fase 3A · API de imputación de horas

**Objetivo:** todas las reglas de imputación están blindadas en el backend.

**Tareas:**
- [x] CRUD de `time_entries` y consulta semanal.
- [x] Validaciones: tramos de 0,25 h, tope de 24 h/día, sin fechas futuras, sin altas en proyectos o tareas inactivos y edición o borrado de registros previos en semanas abiertas.

**Pruebas:**
- `pytest` cubre cada caso límite: 0,10 h falla, 24,25 h en un día falla, mañana falla, una tarea inactiva bloquea el alta pero permite editar y borrar un registro previo.

**Hecho cuando:** toda la batería de casos límite pasa.

**Endpoints** (usuario con sesión, empleado o admin; cada uno solo ve y toca lo suyo):
- `GET /weeks/{lunes}`: semana de lunes a domingo, con su estado (`draft` si no hay fila), la jornada, el total de los 7 días (también los de 0 h), el total semanal y las imputaciones con los nombres de proyecto y tarea.
- `POST /time-entries`, `PUT /time-entries/{id}` y `DELETE /time-entries/{id}`. Al guardar se devuelve también el total del día y el aviso `supera_jornada`.

**Decisiones:**
- Códigos: 422 si los datos no valen (horas, fecha futura, tarea que no es del proyecto, lunes mal indicado, mover a otra semana) y 409 si chocan con el estado (semana enviada, proyecto o tarea desactivados, tope de 24 h). Una imputación de otro usuario da 404, para no revelar que existe.
- `PUT` es una edición completa y puede cambiar el día, pero solo dentro de la misma semana abierta y nunca a una fecha futura. El tope de 24 h se calcula en el día de destino sin contar el propio registro.
- Si el `PUT` mantiene el mismo proyecto y tarea, se permite aunque se hayan desactivado. Si los cambia, el nuevo par tiene que estar activo y vinculado.
- "Hoy" se calcula en la zona `APP_TIMEZONE` (por defecto `Europe/Madrid`).
- Cada escritura bloquea la fila del usuario (`SELECT … FOR UPDATE`) hasta el commit, para que dos peticiones a la vez no puedan pasarse juntas del tope diario.
- Descripción opcional, de 500 caracteres como mucho.
- Las imputaciones de otros usuarios no tienen endpoints de admin: llegan en la Fase 5.

**Estado:** ✅ cerrada el 2026-12-14. `ruff` sin errores, 141 pruebas de `pytest` (61 nuevas), y `eslint`, las unitarias, el build y `playwright` (10) siguen en verde.

## Fase 3B · Vista semanal e indicador de jornada

**Objetivo:** el empleado imputa su día en menos de 30 segundos.

**Tareas:**
- [x] Vista semanal (lunes a domingo) para imputar, editar y borrar horas por proyecto, tarea y descripción.
- [x] Indicador de jornada diaria y semanal frente a la jornada del usuario, con aviso no bloqueante si la supera.

**Pruebas:**
- `playwright`: imputar en varios días, verificar el contador de jornada y comprobar que las tareas inactivas no aparecen en el selector.

**Hecho cuando:** un empleado imputa y corrige su semana desde la vista y los indicadores cuadran.

**Decisiones:**
- La vista semanal es la pantalla de inicio (`/`) para empleados y admin. La semana va en la URL (`/?semana=AAAA-MM-DD`); cualquier fecha lleva a su lunes, y una fecha que no vale lleva a la semana actual.
- Navegación: semana anterior, semana actual (solo si no se está en ella), semana siguiente y «Ir a la fecha». Junto al título, el estado: `Borrador` o `Enviada`.
- "Hoy" lo da el backend (`hoy` en `GET /weeks/{lunes}`, en `APP_TIMEZONE`), para que el navegador no decida qué días son futuros.
- Alta rápida: proyecto, tarea, día, horas y descripción. Enter guarda. Tras guardar se quedan proyecto, tarea y día, y se vacían horas y descripción con el foco en horas. El día por defecto es hoy si está en la semana; si no, el lunes. Los días futuros salen desactivados y marcados «(futuro)».
- Las semanas futuras se pueden ver, pero no muestran el formulario. Una semana enviada se ve en solo lectura, sin formulario ni botones. «Enviar semana» llega en la Fase 4.
- El selector de alta usa `/catalog`, así que solo ofrece lo activo. Al editar, el par actual sigue en el selector aunque esté inactivo, marcado «(inactivo)». El registro lleva la etiqueta «inactivo».
- El borrado se confirma dentro de la página («¿Borrar esta imputación?» → «Sí, borrar» / «No»).
- Los errores 422 y 409 del backend se muestran en el formulario sin perder lo escrito.
- Cada día muestra «6,50 / 8,00 h» y un texto de estado (Sin horas, Incompleto, Completo, ⚠ Supera la jornada; Fin de semana para sábado y domingo sin horas), además del color. El total semanal se compara con jornada × 5 y avisa si la supera. Los avisos no bloquean.
- Todo pasa por server actions de Next con la cookie HttpOnly. La lógica (semanas, fechas, jornada, datos del formulario) está en `src/lib` con sus pruebas unitarias.

**Estado:** ✅ cerrada el 2026-12-14. `ruff` y `eslint` sin errores ni avisos, 141 pruebas de `pytest`, 22 unitarias del frontend, `npm run build` correcto y 16 de `playwright` en verde (6 nuevas: varios días, editar y borrar, aviso de jornada, errores sin perder lo escrito, tareas inactivas, navegación y semana enviada).

## Fase 4 · Envío semanal y resúmenes

**Objetivo:** las semanas enviadas quedan bloqueadas y el empleado ve sus totales.

**Tareas:**
- [x] «Enviar semana»: pasa a `submitted` y bloquea la edición en UI y API.
- [x] «Devolver semana a borrador» para el admin.
- [x] Totales semanal y mensual del usuario.

**Pruebas:**
- `pytest`: bloqueo de escritura al enviar y desbloqueo al devolver a borrador.
- `playwright`: ciclo envío → bloqueo → devolución por el admin.

**Hecho cuando:** el ciclo completo funciona y los totales cuadran.

**Endpoints:**
- `POST /weeks/{lunes}/submit`: el usuario envía su propia semana.
- `GET /summaries/week/{lunes}` y `GET /summaries/month/{AAAA-MM}`: resúmenes del usuario por proyecto y tarea.
- Solo admin: `GET /admin/weeks?user_id=&semana=` (semanas enviadas con sus horas; `semana` admite cualquier día) y `POST /admin/weeks/{user_id}/{lunes}/reopen`.

**Decisiones:**
- No se envía una semana futura (lunes posterior a hoy → 422). La semana en curso sí, aunque queden días por delante.
- Se puede enviar una semana vacía o por debajo de la jornada: la confirmación lo avisa («Has imputado 32,00 de 40,00 h.» y «⚠ Queda por debajo de tu jornada semanal.») pero no lo impide.
- Enviar una semana ya enviada o devolver una que no lo está da 409. Cada usuario envía la suya con `POST /weeks/{lunes}/submit`. (En la Fase 5 se añade que el admin pueda enviar la de cualquiera.)
- Enviar toma el mismo bloqueo de la fila del usuario que las imputaciones: un alta que llega a la vez espera y después ve la semana enviada (409). Devolver bloquea la fila del dueño de la semana.
- Devolver a borrador deja la fila en `draft` con `submitted_at` vacío. Sin tabla de auditoría por ahora; no hubo migración.
- El resumen mensual suma por fecha de cada imputación (borrador y enviadas), separa lo que está en semanas enviadas y en borrador, y lista las semanas que tocan el mes con sus horas dentro del mes. Una semana que cruza de mes (o de año) reparte sus horas.
- Pantallas: «Enviar semana» en la vista semanal con confirmación en la página y fecha de envío en la semana enviada; «Resumen» (`/resumen?semana=&mes=`) para todos; «Semanas» (`/admin/semanas`) para el admin, filtrable por usuario y semana, con «Devolver a borrador» confirmado en la página.
- Errores de negocio comunes en `app/services/errors.py`. Lógica de la interfaz (meses, envío, filtros, formato) en `src/lib` con pruebas unitarias.

**Estado:** ✅ cerrada el 2026-12-14. `ruff` y `eslint` sin errores ni avisos, 170 pruebas de `pytest` (29 nuevas), 34 unitarias del frontend, `npm run build` correcto y 19 de `playwright` en verde (3 nuevas: flujo completo imputar → enviar → solo lectura → devolver como admin → editar → resumen; semana que cruza de mes en el resumen mensual; semana futura sin envío y pantalla de semanas vetada al empleado).

## Fase 5 · Semanas pendientes, panel del admin y exportación (CSV / XLSX)

**Objetivo:** el admin controla y exporta las horas de todo el equipo.

**Tareas:**
- [x] Semanas pendientes de enviar de todo el equipo y «Enviar semana» del admin en nombre de un usuario (requisito añadido antes de empezar la fase).
- [x] Vista de control con filtros por rango de fechas, usuario, proyecto, tarea y estado de la semana.
- [x] Tabla de horas consumidas frente a estimadas, por proyecto y desglosada por tarea.
- [x] Endpoints y botones de descarga en CSV y XLSX que respetan los filtros.

**Pruebas:**
- `pytest`: cálculos de consumidas frente a estimadas, y CSV y XLSX válidos con las columnas esperadas.
- `playwright`: filtrado y descarga.

**Hecho cuando:** el admin filtra, revisa y descarga, y los ficheros cuadran con la pantalla.

**Endpoints** (todos solo para admin):
- `GET /admin/weeks?estado=all|draft|submitted&user_id=&desde=&hasta=&semana=`: semanas enviadas y pendientes, con horas, jornada semanal esperada y quién las envió.
- `POST /admin/weeks/{user_id}/{lunes}/submit`: envía la semana en nombre del usuario. `…/reopen` la devuelve a borrador.
- `GET /admin/entries?desde=&hasta=&user_id=&project_id=&task_id=&estado=&limit=&offset=`: imputaciones filtradas, con el número y el total de horas de todo el filtro.
- `GET /admin/entries/export.csv` y `.xlsx` con los mismos filtros, sin paginar.
- `GET /admin/consumption` con los mismos filtros: consumidas frente a estimadas.

**Decisiones:**
- Migración `a5e7eeb2438f`: `weekly_submissions.submitted_by_id` (quién envió la semana). Las semanas que ya estaban enviadas se marcan como enviadas por su dueño. Devolver a borrador lo vacía. La lista muestra «Por Administrador (admin)» cuando la envió el admin.
- Las semanas pendientes se generan (usuarios × lunes del rango, menos las enviadas), porque una semana en borrador puede no tener fila. Sin fechas, las últimas 8 semanas hasta la actual. Como mucho 53 semanas, y nunca semanas futuras. No hay fecha de alta de usuario en el modelo y no la he añadido: cuentan todas las semanas del rango, también las de 0,00 h.
- Pendientes: solo usuarios activos, salvo que se filtre por un usuario concreto (así se pueden ver y cerrar las de un desactivado).
- El envío del admin usa la misma lógica que el propio: nada de semanas futuras (422), 409 si ya está enviada, 404 si el usuario no existe, y bloqueo de la fila del dueño.
- Imputaciones: filtros combinables y en la URL; la tarea depende del proyecto elegido. El estado de la semana se calcula (sin fila = borrador). Sin fechas, el mes en curso. La pantalla pagina de 50 en 50; la exportación lleva todo lo filtrado. Orden estable: fecha, usuario y registro.
- Consumidas frente a estimadas: se muestran las dos cosas, el histórico (todas las fechas y usuarios, que es el presupuesto real) y lo que entra en el filtro. Restante = estimadas − consumidas (en negativo y con ⚠ si se ha pasado). El % es sobre el histórico; sin estimación se muestra «—». Incluye proyectos y tareas desactivados.
- CSV para Excel en español: UTF-8 con BOM, separador «;», fechas DD/MM/AAAA y horas con coma decimal. XLSX (openpyxl 3.1.5): fechas como fecha real y horas como número con formato 0,00, cabecera fija y autofiltro. Nombre `imputaciones_<desde>_<hasta>.csv|xlsx`.
- Inyección de fórmulas: en CSV, los textos que empiezan por `= + - @`, tabulador o retorno llevan un apóstrofo delante; en XLSX se guardan siempre como texto.
- Las descargas pasan por Next (`/admin/imputaciones/exportar`), que reenvía la petición al backend con el token de la cookie `HttpOnly`.

**Estado:** ✅ cerrada el 2026-12-14. `ruff` y `eslint` sin errores ni avisos, 190 pruebas de `pytest` (20 nuevas), 39 unitarias del frontend, `npm run build` correcto y 22 de `playwright` en verde (3 nuevas: el admin ve las horas por enviar de un empleado y le envía la semana; filtra imputaciones, compara con lo estimado y descarga CSV y XLSX comprobando su contenido; un empleado no abre el panel ni descarga). README con el arranque desde cero.

## Fase 6 · Matriz semanal, Proyecto > Capítulo > Partida y envío por imputación

**Objetivo:** imputar la semana en una matriz (variante A2) sobre la estructura de cada obra, y enviar solo lo que se seleccione.

**Tareas:**
- [x] Modelo Proyecto > Capítulo > Partida, con migración de los datos existentes.
- [x] Importación de la estructura desde Excel e una obra de ejemplo en el seed.
- [x] Fechas futuras permitidas; horas en cuartos, con coma o con punto.
- [x] Estado y envío por imputación; devolución a borrador por imputación.
- [x] Matriz semanal A2 con autoguardado, subtotales, notas y casillas de selección. Vista por día en móvil.
- [x] Admin: catálogo de tres niveles, pantalla de Envíos, y filtros, consumidas y exportación con capítulo y partida.
- [x] Resúmenes por capítulo y partida, con enviadas y borrador.

**Pruebas:**
- `pytest`: migración con datos, importación, reglas de imputación, envío y devolución parciales, resúmenes, consumidas y exportación.
- Unitarias: lectura de horas, agrupación y orden de la matriz, estados y búsqueda de partidas.
- `playwright`: autoguardado, valores no válidos, varias imputaciones en una celda, notas, teclado, fechas futuras, envío y devolución selectivos, catálogo, exportación y 390 px de ancho.

**Hecho cuando:** un empleado rellena su semana sin pulsar «Guardar», envía solo parte y el admin devuelve solo una.

**Endpoints que cambian:**
- `POST /time-entries` y `PUT /time-entries/{id}` reciben `partida_id` (el proyecto y el capítulo se deducen).
- `POST /time-entries/submit {ids}` envía las propias. Solo admin: `POST /admin/entries/submit {ids}` y `POST /admin/entries/reopen {ids}`.
- `POST /projects/{id}/chapters`, `PATCH /chapters/{id}`, `POST /chapters/{id}/partidas`, `PATCH /partidas/{id}`.
- Solo admin: `GET /admin/hours-by-user`. Los filtros de `/admin/*` añaden `chapter_id`, `partida_id` y `estado`.
- Desaparecen `/weeks/{lunes}/submit`, `/admin/weeks…` y `/projects/{id}/tasks`.

**Decisiones:**
- Migración `c41d7be0a2f6`: cada tarea pasa a ser una partida, con el mismo id, en el capítulo «00 · General» de su proyecto y con códigos 01, 02… Cada imputación hereda el estado, la fecha y el autor del envío de su semana. Tiene vuelta atrás.
- `weekly_submissions` se elimina: con el estado en cada imputación, el de la semana se calcula («Borrador», «Enviada en parte» o «Enviada») y no puede contradecirlo.
- Enviar y devolver es todo o nada: si una de las seleccionadas no se puede cambiar, no cambia ninguna. Las de fechas futuras también se pueden enviar.
- Excel: en git solo va un ejemplo inventado, porque el repo es público. Los reales están en `Documentacion/` (ignorada) y se cargan con `app.import_estructura`. Reimportar no borra, no duplica y no toca horas estimadas ni estados. Las partidas sin descripción quedan como «(sin descripción)».
- Horas estimadas opcionales: el Excel no las trae.
- Celda vacía o con una imputación en borrador: se escribe encima, y vaciarla la borra. Con varias, muestra la suma (×2) y se edita en su detalle (clic o F2), con horas y nota de cada una. Con todo enviado, candado; en su detalle se puede añadir otra en borrador.
- El autoguardado va en cola, de uno en uno. Lo que no se puede guardar se queda escrito en rojo con su motivo, y se reintenta al volver a salir de la celda.
- Nada viene seleccionado. Una celda seleccionada con un error impide el envío.
- Cambiar el código de una fila pasa todas sus imputaciones a la partida nueva. Si la fila tiene alguna enviada, el código no se puede cambiar.
- La matriz tiene siempre una fila vacía por proyecto y tres para otros proyectos. Las horas escritas antes de elegir la partida se guardan al elegirla.
- «Semanas» pasa a ser «Envíos» (`/admin/envios`), con las horas por usuario debajo.
- Sin dependencias nuevas.

**Estado:** ✅ cerrada el 2026-12-22. `ruff` y `eslint` sin errores ni avisos, 222 pruebas de `pytest`, 43 unitarias del frontend, `tsc` y `npm run build` correctos y 30 de `playwright` en verde.
