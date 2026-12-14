# Pruebas de extremo a extremo (Playwright)

Se ejecutan contra los servidores locales. Si el frontend no está levantado, Playwright lo arranca solo (`npm run dev` en `../frontend`).

```powershell
cd e2e
npm install
npx playwright install chromium
npx playwright test
```
