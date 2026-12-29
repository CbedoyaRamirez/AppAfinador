# CLAUDE.md — Afinador Cromático Universal + Probador de Armónicas (PWA)

## Propósito
PWA de alta precisión con dos módulos:
1. **Afinador** cromático y guiado para guitarras (6/7/8 cuerdas) y bajos (4/5/6 cuerdas), con afinaciones alternativas.
2. **Probador de armónicas** diatónicas (Richter, 12 tonalidades) y cromáticas (12/16 celdas): mapa de celdas, *bend tracker* y diagnóstico de lengüetas.

La especificación funcional vive en [`docs/SPEC.md`](docs/SPEC.md). Es la fuente de verdad. Si el código y la SPEC no coinciden, se corrige uno de los dos de forma explícita; nunca se deja la divergencia en silencio.

## Flujo SDLC (Spec-Driven Development)
No se escribe código de implementación sin que la fase correspondiente esté **aprobada explícitamente por el usuario**.

| Fase | Entregable | Estado |
|---|---|---|
| 0 — Gobernanza | `CLAUDE.md`, árbol de directorios | ✅ Completada |
| 1 — Especificación | `docs/SPEC.md` | ✅ Aprobada (2026-12-29) |
| 2 — Arquitectura | `docs/ARCHITECTURE.md` | ✅ Aprobada (2026-12-29) |
| 3 — Plan | `docs/PLAN.md` (4 sprints) | ✅ Aprobada (2026-12-29) |
| Sprint 1 — Core DSP | `src/dsp` + `tests/dsp` | ✅ Aprobado (2026-12-29) |
| Sprint 2 — Audio Engine & Tuner UI | `src/audio`, `src/state`, `/tuner` | ✅ Completado (pendiente de prueba manual) |
| Sprint 3 — Harmonica Tester | `src/instruments/harmonica`, `/harmonica` | ✅ Completado (pendiente de prueba con armónica real) |
| Sprint 4 — PWA, calibración y E2E | `/settings`, SW, tono, `tests/e2e` | ✅ Completado |
| Sprint 5 — CI/CD y GitHub Pages | `.github/workflows/ci.yml`, base path | 🚧 En curso |

Al cerrar cada fase o sprint: actualiza esta tabla, detente y pide confirmación antes de continuar.

## Stack obligatorio
Versiones verificadas con `npm view` el 2026-12-29. Fíjalas al crear `package.json`.

- **Framework:** Next.js 16.x (App Router). Sin Pages Router.
- **Lenguaje:** TypeScript estricto: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`. Prohibido `any` (usa `unknown` y estrecha el tipo).
- **Estilos:** Tailwind CSS 4.x.
- **Audio:** Web Audio API nativa: `AudioContext`, `MediaStreamAudioSourceNode`, `GainNode`, `BiquadFilterNode`, `AnalyserNode` (solo para visualización) y **`AudioWorklet`** (detección de pitch fuera del hilo principal).
- **Pitch detection:** **McLeod Pitch Method (MPM)** con NSDF vía FFT propia, implementado en TypeScript puro (decisión ADR-01 en `docs/ARCHITECTURE.md`).
- **Estado:** Zustand 5 (estado discreto + `persist`). La aguja se anima por `requestAnimationFrame` con escritura directa al DOM (ADR-05).
- **Build del worklet:** esbuild compila `src/audio/worklet/pitch-processor.ts` → `public/worklets/pitch-processor.js` (generado; no se edita a mano).
- **Export:** `output: "export"` (sitio estático) + Service Worker propio.
- **Testing:** Vitest 5.x (unitarias / matemáticas DSP) y Playwright 1.66.x (E2E con micrófono simulado y señales sintéticas).
- **Lint:** ESLint 10 (flat config) con reglas de Next.js y TypeScript.
- **PWA:** Service Worker propio o generado, manifest y funcionamiento 100 % offline.

## Reglas de DSP (no negociables)
1. **Prohibido** usar librerías de pitch detection de caja negra. El algoritmo debe exponer y permitir configurar el umbral de claridad/probabilidad (YIN: `threshold` sobre la CMNDF; MPM: `k` y claridad mínima).
2. La detección corre dentro del `AudioWorkletProcessor`. El hilo principal solo recibe `{ frequency, clarity, rms, timestamp }` por `port.postMessage` y renderiza con `requestAnimationFrame`.
3. En el bucle caliente no se asigna memoria: los `Float32Array` se reservan una vez y se reutilizan. Nada de `map`/`filter`/closures por frame.
4. La precisión sub-muestra se obtiene refinando cada pico sobre la **NSDF continua** (autocorrelación evaluada desde el espectro de potencia, ADR-02). La interpolación parabólica solo sirve para estimar alturas de forma barata.
5. `src/dsp` y `src/instruments` son **puros**: no importan React, DOM ni Web Audio. Así se pueden probar en Node/Vitest y reutilizar dentro del worklet.
6. Las frecuencias se **derivan siempre** de `f(n) = A4 · 2^((n − 69) / 12)` con el `A4` configurado. No hay frecuencias hardcodeadas en el código de producción. Los valores literales solo aparecen en tests, como valores esperados.
7. Los cents se calculan como `1200 · log2(f / f_ref)`.

## Quality Gates
| Gate | Criterio |
|---|---|
| Latencia | `< 50 ms` desde que se completa un *hop* de audio hasta que el resultado llega a la UI (definición completa en SPEC §6, RNF-01). |
| Precisión | `± 1 cent` con señales sintéticas en el rango garantizado **B0 (30.87 Hz) – C8 (4186.01 Hz)**. |
| Fluidez | Aguja a 60 FPS. Ningún frame del hilo principal por encima de 16 ms por culpa del audio. |
| Verde obligatorio | `npm run typecheck && npm run lint && npm run test` pasan **antes de cualquier commit o cambio de fase**. |
| E2E | Desde el Sprint 4, `npm run test:e2e` en verde antes de una release. |

Nunca uses `--no-verify` ni desactives reglas de lint o tests para pasar un gate. Si un gate falla, se arregla la causa.

**CI/CD:** GitHub Actions (`.github/workflows/ci.yml`) repite los gates y los E2E en cada push y PR. No se fusiona a `master` con la CI en rojo: cada push a `master` despliega a GitHub Pages (https://cbedoyaramirez.github.io/AppAfinador/).

**Base path:** la app se publica bajo `/AppAfinador`. Toda URL absoluta a `public/` (worklet, SW, manifest, iconos) pasa por `withBase()` de `src/lib/base-path.ts`; `next/link` y `/_next/*` ya los prefija Next. En E2E se navega con rutas relativas (`page.goto("tuner")`).

## Convenciones
- **Idioma:** documentación en español; código, identificadores, comentarios y mensajes de commit en inglés.
- **TDD** obligatorio en `src/dsp` y `src/instruments`: primero el test que falla, luego la implementación.
- Los tests van en `/tests`, con la misma estructura que el dominio (`tests/dsp`, `tests/instruments`). Los generadores de señales sintéticas están en `tests/fixtures`.
- Cada test referencia el ID de requisito de la SPEC que cubre (p. ej. `// RF-T03`).
- Los componentes de React no contienen lógica DSP ni tablas de notas: las consumen de `src/dsp` y `src/instruments`.
- Estado de UI en `src/state`. Las preferencias (A4, noise gate, EMA, temperamento) se persisten en `localStorage`.
- Commits pequeños con mensajes en inglés en modo imperativo. Solo se hace commit cuando el usuario lo pide.

## Comandos
```bash
npm run dev         # Worklet watch (esbuild) + Next.js dev server
npm run build:worklet # Bundle src/audio/worklet → public/worklets (also runs before build)
npm run build       # Production build
npm run typecheck   # tsc --noEmit
npm run lint        # eslint .
npm run test        # vitest run
npm run test:e2e    # playwright test (requires a fresh build in out/)
npm run e2e         # build + playwright test
```

## Mapa de carpetas
```
docs/                       SPEC, ARCHITECTURE, PLAN
public/icons/               PWA icons
public/worklets/            Compiled AudioWorklet processor
src/app/                    App Router routes: /, /tuner, /harmonica, /settings
src/components/tuner/       Needle, strobe, string selector
src/components/harmonica/   Hole map, bend tracker, reed report
src/components/ui/          Shared high-contrast primitives
src/dsp/                    PURE: yin/mpm, note math, cents, EMA, noise gate
src/audio/                  AudioContext, mic permissions, node graph, worklet bridge, tone generator
src/instruments/tunings/    PURE: guitar 6/7/8, bass 4/5/6 definitions
src/instruments/harmonica/  PURE: Richter layouts, chromatic layouts, temperaments
src/state/                  UI stores (tuner, harmonica, settings)
src/lib/                    Generic utilities
tests/dsp/                  Vitest: synthetic signal accuracy (±1 cent)
tests/instruments/          Vitest: tables vs SPEC
tests/fixtures/             Synthetic signal generators (sine, harmonics, noise)
tests/e2e/                  Playwright: fake mic / injected signals
```
