# Afinador

[![CI](https://github.com/CbedoyaRamirez/AppAfinador/actions/workflows/ci.yml/badge.svg)](https://github.com/CbedoyaRamirez/AppAfinador/actions/workflows/ci.yml)

**App publicada:** https://cbedoyaramirez.github.io/AppAfinador/ (ábrela en el móvil para instalarla como PWA).

PWA de alta precisión: **afinador cromático** para guitarras (6/7/8 cuerdas) y bajos (4/5/6 cuerdas) y **probador de armónicas** diatónicas y cromáticas. Funciona sin conexión y el audio nunca sale del dispositivo.

- Especificación: [`docs/SPEC.md`](docs/SPEC.md) · Arquitectura: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · Plan: [`docs/PLAN.md`](docs/PLAN.md)
- Reglas del proyecto para agentes: [`CLAUDE.md`](CLAUDE.md)

## Requisitos

- Node.js 24+ y npm 11+
- Navegador con Web Audio y AudioWorklet: Chrome/Edge, Firefox, Safari 16+ (iOS incluido)
- El micrófono solo funciona en **HTTPS** o en `http://localhost`

## Desarrollo

```bash
npm install
npm run dev            # worklet en watch + next dev → http://localhost:3000
```

Probar en un móvil de la red local (requiere HTTPS):

```bash
npm run dev -- --experimental-https
```

Añade `?debug=1` a la URL para ver latencia (p50/p95), FPS, frecuencia de muestreo y claridad.

## Calidad

```bash
npm run typecheck      # next typegen + tsc --noEmit
npm run lint           # ESLint (incluye reglas de capas puras)
npm run test           # Vitest: DSP, instrumentos, audio, utilidades
npm run test:coverage  # cobertura de src/dsp y src/instruments (umbral 95 %; excluye el benchmark de tiempos)
npm run e2e            # build + Playwright (Chromium, Firefox, WebKit)
```

La primera vez, instala los navegadores de Playwright: `npx playwright install chromium firefox webkit`.

> Playwright WebKit para Windows no incluye Web Audio: en ese proyecto solo corren las pruebas sin audio (etiqueta `@audio` excluida). Safari real se verifica manualmente.

## CI/CD

GitHub Actions (`.github/workflows/ci.yml`) ejecuta en cada push y pull request: typecheck → lint → tests con cobertura → build bajo `/AppAfinador` → E2E en Chromium, Firefox y WebKit. Cada push a `master` con todo en verde despliega ese mismo build en GitHub Pages.

Reproducir localmente el build de producción (bajo la sub-ruta de GitHub Pages):

```bash
NEXT_PUBLIC_BASE_PATH=/AppAfinador npm run build
BASE_PATH=/AppAfinador npx playwright test      # E2E contra http://localhost:4320/AppAfinador/
```

> En Git Bash para Windows antepón `MSYS_NO_PATHCONV=1` para que no convierta `/AppAfinador` en una ruta de Windows.

## Build y despliegue

```bash
npm run build          # worklet → next build (export estático en out/) → service worker
node scripts/serve-out.mjs   # sirve out/ en http://localhost:4320 para comprobarlo
```

`out/` es un sitio estático: se puede desplegar en cualquier hosting HTTPS. El servidor debe:

1. Resolver `/ruta` → `ruta.html` (como `try_files $uri $uri.html $uri/` en Nginx).
2. Servir `public/sw.js` sin caché agresiva (`Cache-Control: no-cache`) para que las actualizaciones lleguen.
3. Opcional: reescribir `ruta/__next.seg.__PAGE__.txt` → `ruta/__next.seg/__PAGE__.txt` (prefetch de Next 16 en export estático; el service worker ya lo hace en el cliente).

## Scripts auxiliares

| Script | Uso |
|---|---|
| `scripts/build-worklet.mjs` | Empaqueta el AudioWorklet (y `src/dsp`) en `public/worklets/pitch-processor.js` |
| `scripts/build-sw.mjs` | Post-build: genera `out/sw.js` con la lista de precache y versión por hash |
| `scripts/gen-icons.mjs` | Regenera los iconos PWA de `public/icons/` (`npm run gen:icons`) |
| `scripts/gen-wav.mjs` | WAV sintético para la prueba con micrófono falso de Chromium |
| `scripts/serve-out.mjs` | Servidor estático de `out/` (usado por Playwright) |
