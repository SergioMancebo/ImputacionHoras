# Pruebas de extremo a extremo (Playwright)

Playwright levanta su propio entorno: un backend en :8100 con la base de datos `<POSTGRES_DB>_e2e`, que se borra en cada ejecución, y el frontend compilado en :3100. No toca los servidores ni los datos de desarrollo.

```powershell
cd e2e
npm install
npx playwright install chromium
npx playwright test
```
