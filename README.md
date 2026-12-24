# Plata

Cuentas y gastos desde el iPhone, sin conexión. Los datos viven solo en el dispositivo (IndexedDB): este repo no tiene ni debe tener saldos ni copias exportadas.

```bash
npm install
npm run dev      # desarrollo
npm test         # tests
npm run build    # versión de producción en dist/
```

Cada push a `main` corre los tests y publica en GitHub Pages (`.github/workflows/pages.yml`). Una sola vez hay que activar **Settings → Pages → Source: GitHub Actions**.

- `src/money.ts`: monedas, formato, lectura de montos y conversión. Montos enteros en la unidad mínima.
- `src/ledger.ts`: movimientos, saldos calculados, copia JSON y CSV.
- `src/db.ts`: IndexedDB. `src/quotes.ts`: cotizaciones de dolarapi.com.

Dependencias: `react`, `react-dom`, `lucide-react` (íconos). Para compilar: `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `vite-plugin-pwa` (uso sin conexión), `typescript`, `vitest` y tipos.
