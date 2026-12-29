# PLAN — Implementación iterativa y pruebas

| Campo | Valor |
|---|---|
| Versión | 1.0 (borrador para aprobación) |
| Fecha | 2026-12-29 |
| Fase | 3 — Plan de implementación |
| Base | [`SPEC.md`](SPEC.md) v1.0 · [`ARCHITECTURE.md`](ARCHITECTURE.md) v1.0 (aprobadas) |

---

## 0. Reglas de ejecución

1. **Orden estricto**: un sprint empieza solo cuando el anterior cumple su *Definition of Done* (DoD) y el usuario lo aprueba.
2. **TDD** en `src/dsp` y `src/instruments`: test rojo → implementación mínima → verde → refactor. El commit incluye el test.
3. **Quality gate por tarea**: `npm run typecheck && npm run lint && npm run test` en verde antes de marcar una tarea como hecha. Desde el Sprint 4 se añade `npm run test:e2e` antes del cierre del sprint.
4. Cada tarea indica los **IDs de requisito** que cubre. Cada test lleva el comentario con su ID (`// RF-H20`).
5. **Commits** pequeños, en inglés, uno o varios por tarea, y solo cuando el usuario lo pida.
6. Al cerrar un sprint: se actualiza la tabla de estado de `CLAUDE.md` y la sección 7 de este documento, se hace una demo y se pide aprobación.

Leyenda de tamaño: **S** ≤ ½ día · **M** ≈ 1 día · **L** ≈ 2 días (orientativo).

---

## Sprint 1 — Core DSP (TypeScript puro + Vitest)

**Objetivo:** detector MPM preciso a ±1 ¢ entre B0 y C8, sin asignaciones de memoria, validado con señales sintéticas. **Riesgo principal del proyecto: se valida aquí primero.**

### Tareas

| ID | Tarea | Archivos | Req. | Tam. |
|---|---|---|---|---|
| S1-01 | **Andamiaje del proyecto**: `create-next-app` (TS, App Router, Tailwind 4, ESLint, `src/`), versiones fijadas; tsconfig estricto (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`); scripts `typecheck`, `lint`, `test`, `test:watch`; Vitest 5 con `environment: node` y coverage v8; regla `no-restricted-imports` por capa (ARCH §1) | `package.json`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`, `next.config.ts` (`output: "export"`) | RNF-08 | M |
| S1-02 | Fixtures: PRNG mulberry32 con semilla; generadores `sine`, `harmonic`, `weakFundamental`, `whiteNoise`, `mix`, `atDbfs` | `tests/fixtures/prng.ts`, `tests/fixtures/signals.ts` | — | S |
| S1-03 | `note-math`: `midiToFrequency`, `frequencyToMidi`, `noteFromFrequency`, `centsBetween`, `noteName(midi, preferFlats)`. Tests con la tabla completa ARCH §6.1 (108 notas, ±0.005 Hz) y A4 = 432/440/445 | `src/dsp/note-math.ts`, `tests/dsp/note-math.test.ts` | RN-01, RN-02, RN-08 | S |
| S1-04 | FFT radix-2 real iterativa *in place* con twiddles/bit-reversal precalculados; IFFT. Tests contra DFT ingenua (256–8192, error < 1e-4) y Parseval | `src/dsp/fft.ts`, `tests/dsp/fft.test.ts` | ADR-01 | M |
| S1-05 | Autocorrelación por FFT con zero-padding a 2W, buffers preasignados | `src/dsp/autocorrelation.ts` (+ test vs autocorrelación directa) | ADR-01 | S |
| S1-06 | `level`: RMS, dBFS. `ema`. `stability` (ventana deslizante por tiempo: media, σ, mediana) | `src/dsp/level.ts`, `ema.ts`, `stability.ts` + tests | RN-03, RN-04, RF-H31 | S |
| S1-07 | **`McLeodPitchDetector`**: NSDF, key maxima, selección con `k`, claridad, interpolación parabólica, límites `fMin/fMax`, `configure()` que reasigna buffers solo al cambiar el tamaño | `src/dsp/mpm.ts`, `src/dsp/interpolation.ts`, `src/dsp/types.ts` | RF-T01, RF-T03 | L |
| S1-08 | **Refinamiento de picos** sobre la NSDF continua (ADR-02 revisada; sustituye al multi-periodo) | `src/dsp/mpm.ts` | ADR-02, RNF-02 | M |
| S1-09 | **Matriz de precisión**: 86 notas B0–C8 × {senoide, armónicos 2–6, fundamental débil} × {44.1, 48 kHz} × {−37, 0, +23 ¢} → `|error| ≤ 1 ¢`. Casos nombrados: **B0 = 30.87 Hz** (ventana 4096) y **C7 = 2093 Hz** (ventana 2048) | `tests/dsp/mpm.accuracy.test.ts` | RNF-02, RF-T03 | M |
| S1-10 | Robustez: lectura mostrada (mediana 300 ms) ±1 ¢ a 30 dB y ±1.5 ¢ a 20 dB (p95), 0 errores de octava, silencio → sin lectura, ruido → claridad < 0.85 | `tests/dsp/mpm.robustness.test.ts` | RNF-03, RN-03 | S |
| S1-11 | Rendimiento: `detect()` con W = 4096 en < 5 ms (mediana de 200) y **cero asignaciones** en el camino caliente (verificado instrumentando los buffers o con `--expose-gc` + `process.memoryUsage`) | `tests/dsp/mpm.performance.test.ts` | RNF-01, CLAUDE DSP-3 | S |
| S1-12 | `ReadingPipeline` (puro, tiempo inyectado): nota, resolutor de objetivo inyectable, EMA con reinicio (cambio de objetivo / >200 ms de silencio), estabilidad 300 ms, `inTune` (\|¢\| ≤ 2 durante 300 ms) | `src/dsp/reading-pipeline.ts` + test | RN-04, RN-05 | M |

### Punto de control intermedio (tras S1-09)
Si la matriz de precisión **no** pasa en C7–C8 con ADR-02, se implementa el **plan B** (interpolación de Lagrange/sinc de 4 puntos sobre la NSDF, ARCH §3.1) **antes** de S1-10. Si el plan B tampoco lo consigue, se para el sprint y se informa al usuario con los datos medidos. No se relaja la tolerancia sin aprobación.

### DoD Sprint 1
- [ ] Gates en verde: `typecheck`, `lint`, `test`.
- [ ] Matriz de precisión completa ≤ 1 ¢ (informe impreso por el test: error máximo y p95 por octava).
- [ ] `detect()` < 5 ms con W = 4096 y sin asignaciones.
- [ ] Cobertura de `src/dsp` ≥ 95 % de líneas.
- [ ] `src/dsp` sin imports de React, DOM ni Web Audio (lo verifica ESLint).

**Demo:** `npm run test -- --reporter=verbose` con la tabla de errores por nota.

---

## Sprint 2 — Audio Engine y UI del Afinador

**Objetivo:** afinador funcional en el navegador con micrófono real: modo cromático y guiado, aguja/estrobo fluidos a 60 FPS.

### Tareas

| ID | Tarea | Archivos | Req. | Tam. |
|---|---|---|---|---|
| S2-01 | Catálogo de las 14 afinaciones (lista de MIDI) + presets de filtro; tests contra SPEC §3.3 | `src/instruments/tunings/{types,catalog}.ts`, `tests/instruments/tunings.test.ts` | §3.3, RF-T10 | S |
| S2-02 | `nearestString` y resolutor guiado (auto / cuerda fija, desviación hasta ±1200 ¢, dirección subir/bajar). Test CA-T05 (80 Hz → E2, −51.3 ¢) | `src/instruments/tunings/resolve.ts` + test | RF-T11, RF-T12 | S |
| S2-03 | **Worklet** `pitch-processor`: ring buffer 8192, hop 512, gate, mute, mensajes tipados; script esbuild `build:worklet` enganchado a `predev`/`prebuild` | `src/audio/worklet/pitch-processor.ts`, `src/audio/messages.ts`, `scripts/build-worklet.ts` | ARCH §3.3–3.4 | M |
| S2-04 | Test del worklet en Node: se simula `AudioWorkletGlobalScope` (stub de `registerProcessor`/`port`), se alimentan cuantos de 128 muestras de una senoide y se verifica el número de mensajes por hop, gate y mute | `tests/dsp/pitch-processor.test.ts` | RN-03, RN-07 | S |
| S2-05 | `permissions.ts`: `getUserMedia` con EC/NS/AGC desactivados y errores tipados (`denied`, `not-found`, `busy`, `insecure-context`, `unsupported`) | `src/audio/permissions.ts` | RF-U06, ADR-08 | S |
| S2-06 | `graph.ts` + `engine.ts`: grafo de ARCH §2.1, presets §2.2 con `setTargetAtTime`, ciclo de vida §2.4 (gesto de usuario, `visibilitychange`), puente de mensajes hacia `ReadingPipeline` | `src/audio/graph.ts`, `src/audio/engine.ts` | ARCH §2 | L |
| S2-07 | Stores Zustand: `settings` (persist + versión), `engine`, `tuner` | `src/state/*.ts` | RF-U07 (parcial) | S |
| S2-08 | `MicPermissionGate`: pantalla explicativa + estados de error con instrucciones | `src/components/audio/MicPermissionGate.tsx` | RF-U06 | S |
| S2-09 | **Aguja** (SVG, rAF, spring de 60 ms, escritura directa a `transform`) y **Estrobo** (Canvas, velocidad ∝ cents) | `src/components/tuner/Needle.tsx`, `Strobe.tsx`, `src/components/tuner/use-live-reading.ts` | RF-T02, RNF-04, ADR-05 | M |
| S2-10 | `NoteReadout` (nota + octava, Hz con 2 decimales, cents con signo), `TuningPicker`, `StringSelector` (estados: sin probar / grave / aguda / afinada) | `src/components/tuner/*` | RF-T01, RF-T13, RN-05 | M |
| S2-11 | Página `/tuner` con modos cromático/guiado, tema oscuro de alto contraste (7:1), responsive desde 360 px, navegación principal | `src/app/{layout,page}.tsx`, `src/app/tuner/page.tsx`, `src/components/ui/*` | RF-U01, RF-U02, RF-U08 | M |
| S2-12 | Overlay de depuración `?debug=1`: latencia p50/p95 (ARCH §7.3), FPS, sampleRate, claridad | `src/components/audio/DebugOverlay.tsx` | RNF-01 | S |

### DoD Sprint 2
- [ ] Gates en verde.
- [ ] Prueba manual en Chrome (escritorio) y Safari iOS con guitarra o bajo real (o un tono de una app externa): nota correcta en las 14 afinaciones.
- [ ] Overlay: latencia p95 < 50 ms en Chrome escritorio; FPS ≥ 58 sostenido con la aguja en movimiento.
- [ ] Rendimiento de Chrome DevTools: ningún *long task* > 16 ms atribuible al audio durante 30 s.
- [ ] CA-T01…T06 verificados (unitarios donde sea posible; el resto, manualmente; se automatizan en el Sprint 4).

**Demo:** afinar una guitarra en Standard y Drop D, y un bajo de 5 cuerdas (B0), en el móvil.

---

## Sprint 3 — Probador de Armónica y Bend Tracker

**Objetivo:** modelos de armónica completos, mapa interactivo, bend tracker en tiempo real y diagnóstico de lengüetas con reporte exportable.

### Tareas

| ID | Tarea | Archivos | Req. | Tam. |
|---|---|---|---|---|
| S3-01 | Tipos de dominio (`Reed`, `Bend`, `HarmonicaLayout`, `HarmonicaKey`) | `src/instruments/harmonica/types.ts` | ARCH §5 | S |
| S3-02 | `deriveBends` (RN-H01) + `buildRichter(key)` para las 12 tonalidades. Tests: tabla SPEC §4.2, extremos G3 196.00 / F#7 2959.96, CA-H02 | `bends.ts`, `richter.ts` + tests | RF-H01, RN-H01, RN-H02 | M |
| S3-03 | `buildChromatic(12 \| 16)` con slide. Tests: 48/64 lengüetas, C3/C4–C#7 | `chromatic.ts` + test | RF-H02, RN-H04 | S |
| S3-04 | Temperamentos `equal`, `just5`, `just7` calculados desde razones + `targetFrequency`. Tests: offsets SPEC §4.4 a ±0.01 ¢ | `temperament.ts`, `targets.ts` + tests | RF-H03, RN-H03 | S |
| S3-05 | `classifyBend`: natural / ½ / 1 / 1½ / fuera de celda. Test CA-H01 (369.99 Hz, celda 2 → draw ½ F#4) | `bend-classifier.ts` + test | RF-H20…H22 | S |
| S3-06 | Máquina de estados `reed-check` (reducer puro, tiempo inyectado): 300 ms estable con σ < 3 ¢, mediana, timeout de 3 s, fuera de ±50 ¢, umbrales 5/10, recorrido con slide en cromáticas. Tests CA-H03…H06 | `reed-check.ts` + test | RF-H30…H32 | M |
| S3-07 | `buildReport` + `toJSON` (`schemaVersion: 1`) con resumen por estado | `report.ts` + test | RF-H33, RF-H34 | S |
| S3-08 | Store `harmonica` (modelo, tonalidad, slide, celda, sesión en `sessionStorage`) y preset de filtro `harmonica` en el engine | `src/state/harmonica.ts`, `src/audio/graph.ts` | ARCH §2.2, §4.2 | S |
| S3-09 | **HoleMap**: cuadrícula blow/draw/bends, resaltado en vivo (incluidas notas duplicadas en dos celdas), conmutador de slide | `src/components/harmonica/HoleMap.tsx` | RF-H10…H12 | M |
| S3-10 | **BendMeter** (vertical, de natural a bend máximo, rAF) | `src/components/harmonica/BendMeter.tsx` | RF-H21 | S |
| S3-11 | **ReedCheckWizard**: flujo guiado, saltar/repetir, indicación de qué hacer con la lengüeta (limar punta/base), estados con icono + texto | `src/components/harmonica/ReedCheckWizard.tsx` | RF-H30, RF-H32, RF-U01 | M |
| S3-12 | **ReedReport** + exportación PNG (Canvas 2D propio) y JSON (descarga) | `ReedReport.tsx`, `report-canvas.ts` | RF-H33, RF-H34 | M |
| S3-13 | Página `/harmonica` (selector de modelo/tonalidad/temperamento con advertencia de §4.4) | `src/app/harmonica/page.tsx` | RF-H01…H03 | S |

### DoD Sprint 3
- [ ] Gates en verde. Cobertura de `src/instruments` ≥ 95 %.
- [ ] Prueba manual con una armónica real (o tonos sintéticos de otra app): detección de bends en las celdas 1–4 y diagnóstico completo de 20 lengüetas.
- [ ] Reporte PNG legible en móvil; JSON válido contra su tipo.
- [ ] CA-H01…H06 cubiertos por tests unitarios.

**Demo:** diagnóstico completo de una armónica diatónica en C con exportación del reporte.

---

## Sprint 4 — PWA, calibración, tono de referencia y E2E

**Objetivo:** app instalable y offline, ajustes completos, tono de referencia y batería E2E automatizada en 3 navegadores.

### Tareas

| ID | Tarea | Archivos | Req. | Tam. |
|---|---|---|---|---|
| S4-01 | Página `/settings`: A4 (432–445, paso 0.5), gate, claridad, α de EMA, ganancia de entrada, aguja/estrobo, tema, espectro. Propagación al worklet en caliente | `src/app/settings/page.tsx`, `src/components/ui/Slider.tsx` | RN-01, RF-U07 | M |
| S4-02 | **Tono de referencia**: oscilador sine/triangle C2–C7, envolvente de 20 ms, volumen, mute del worklet + 100 ms (ARCH §2.3). Integrado en afinador (botón rápido) y HoleMap (tocar una celda) | `src/audio/tone-generator.ts`, `src/components/audio/ReferenceTone.tsx` | RF-U05, RF-H13 | M |
| S4-03 | Espectro y forma de onda opcionales (AnalyserNode, Canvas, desactivados por defecto) | `Spectrum.tsx`, `Waveform.tsx` | RF-U04 | S |
| S4-04 | Modo escenario: tipografía ≥ 96 px, controles ≥ 48 px, Wake Lock | `src/components/ui/StageMode.tsx` | RF-U03 | S |
| S4-05 | **PWA**: `app/manifest.ts`, iconos (192/512/maskable), `public/sw.js` + `scripts/build-sw.ts` (precache con hashes, cache-first para estáticos y worklet), `sw-register` + aviso de nueva versión | `src/app/manifest.ts`, `public/sw.js`, `scripts/build-sw.ts`, `src/components/pwa/*` | RNF-05, ADR-07 | M |
| S4-06 | Playwright: config (servir `out/`, Chromium/WebKit/Firefox, 360×740 y 1280×800), helper `fake-mic.ts` (`addInitScript` + `window.__testSignal`, solo con `NEXT_PUBLIC_E2E=1`), `scripts/gen-wav.ts` para la prueba de humo con fake capture de Chromium | `playwright.config.ts`, `tests/e2e/helpers/fake-mic.ts`, `scripts/gen-wav.ts` | ADR-10 | M |
| S4-07 | E2E afinador: CA-T01…T06, cambio de A4 a 432 (CA-T02), estrobo | `tests/e2e/tuner.spec.ts` | §3.4 | M |
| S4-08 | E2E armónica: CA-H01…H06, flujo de diagnóstico completo con señales inyectadas, descarga de JSON/PNG | `tests/e2e/harmonica.spec.ts` | §4.9 | M |
| S4-09 | E2E permisos (denegado → pantalla de recuperación) y **offline** (`setOffline(true)` tras la primera carga) | `tests/e2e/permissions.spec.ts`, `offline.spec.ts` | RF-U06, RNF-05 | S |
| S4-10 | E2E latencia: p95 < 50 ms (Chromium) leyendo las métricas del overlay | `tests/e2e/latency.spec.ts` | RNF-01 | S |
| S4-11 | Accesibilidad: `@axe-core/playwright` sin violaciones *serious/critical*; contraste ≥ 7:1 en lecturas principales | `tests/e2e/a11y.spec.ts` | RF-U01 | S |
| S4-12 | Lighthouse PWA/Performance (manual o con CI): instalable, offline; README con instrucciones de desarrollo y despliegue | `README.md` | RNF-05, RNF-07 | S |

### DoD Sprint 4
- [ ] `typecheck`, `lint`, `test` y `test:e2e` en verde en los 3 navegadores.
- [ ] App instalable; funciona en modo avión tras la primera visita.
- [ ] Latencia p95 < 50 ms (E2E Chromium).
- [ ] Sin violaciones de accesibilidad serias.
- [ ] `npm run build` genera `out/` desplegable.

**Demo:** instalar la PWA en el móvil, activar el modo avión, afinar con el tono de referencia y ejecutar un diagnóstico de armónica.

---

## Sprint 5 — CI/CD y despliegue en GitHub Pages

**Objetivo:** que cada cambio pase automáticamente todos los gates y que la app esté publicada por HTTPS en https://cbedoyaramirez.github.io/AppAfinador/ (RNF-09).

| ID | Tarea | Archivos | Req. | Tam. |
|---|---|---|---|---|
| S5-01 | Documentación del sprint: RNF-09, ARCH §8.1 + ADR-11, este plan, estado en CLAUDE.md | `docs/*`, `CLAUDE.md` | RNF-09 | S |
| S5-02 | Base path configurable `NEXT_PUBLIC_BASE_PATH` + `withBase()` (con test) | `src/lib/base-path.ts`, `next.config.ts` | RNF-09 | S |
| S5-03 | URLs de `public/` con base: worklet (movido a `engine.ts`), registro del SW con `scope`, manifest, iconos del head; `public/.nojekyll` | `src/audio/engine.ts`, `src/components/pwa/ServiceWorker.tsx`, `src/app/manifest.ts`, `src/app/layout.tsx` | RNF-05 | S |
| S5-04 | Service worker consciente de la base (`registration.scope`) y precache prefijado | `public/sw.js`, `scripts/build-sw.mjs` | RNF-05 | S |
| S5-05 | E2E bajo base path: `serve-out` con `BASE_PATH`, `baseURL` con sub-ruta, navegación relativa, WebKit con audio fuera de Windows, test de recursos bajo la base | `scripts/serve-out.mjs`, `playwright.config.ts`, `tests/e2e/*` | RNF-09 | M |
| S5-06 | Workflow de GitHub Actions: quality → e2e → deploy | `.github/workflows/ci.yml` | RNF-09 | S |
| S5-07 | Activar Pages (fuente: GitHub Actions), PR `sprint-5` → `master` con CI en verde, merge y despliegue | GitHub | RNF-09 | S |
| S5-08 | README con URL pública, badge de CI y ejecución local con base path | `README.md` | — | S |

### DoD Sprint 5
- [ ] Gates locales en verde y E2E en verde con y sin `BASE_PATH=/AppAfinador`.
- [ ] CI en verde en el PR y en `master`; job `deploy` correcto.
- [ ] La URL pública carga, detecta con micrófono simulado, sirve manifest/iconos y funciona offline.

---

## 5. Matriz de trazabilidad (requisito → sprint → verificación)

| Requisito | Sprint | Verificación |
|---|---|---|
| RN-01, RN-02, RN-08 | S1 (lógica), S4 (UI A4) | `note-math.test.ts`, `tuner.spec.ts` |
| RN-03, RN-04, RN-05 | S1 | `mpm.robustness`, `reading-pipeline.test.ts` |
| RN-06, RN-07, RNF-02, RNF-03 | S1 | `mpm.accuracy`, `mpm.robustness` |
| RNF-01 | S1 (cómputo), S2 (overlay), S4 (E2E) | `mpm.performance`, `latency.spec.ts` |
| RF-T01…T04 | S1–S2 | unitarios + manual S2 + `tuner.spec.ts` |
| RF-T10…T14, §3.3 | S2 | `tunings.test.ts`, `tuner.spec.ts` |
| RN-H01…H04, RF-H01…H03 | S3 | `richter`, `bends`, `chromatic`, `temperament` tests |
| RF-H10…H13 | S3 (+ S4 para H13) | manual + `harmonica.spec.ts` |
| RF-H20…H22 | S3 | `bend-classifier.test.ts`, `harmonica.spec.ts` |
| RF-H30…H34 | S3 | `reed-check`, `report` tests, `harmonica.spec.ts` |
| RF-U01…U03, U08 | S2, S4 | `a11y.spec.ts`, manual |
| RF-U04, U05, U07 | S4 | `tuner.spec.ts`, manual |
| RF-U06 | S2, S4 | `permissions.spec.ts` |
| RNF-04 | S2 | overlay FPS + DevTools |
| RNF-05 | S4 | `offline.spec.ts`, Lighthouse |
| RNF-06 | Todos | Revisión: sin `fetch` de audio; sin analítica |
| RNF-07 | S2 (manual), S4 (3 motores E2E) | Playwright |
| RNF-08 | Todos | gates por tarea |
| RNF-09 | S5 | `.github/workflows/ci.yml` + test de recursos bajo la base |

---

## 6. Riesgos del plan

| Riesgo | Sprint | Disparador | Respuesta |
|---|---|---|---|
| ±1 ¢ en C7–C8 no alcanzable con ADR-02 | S1 | S1-09 en rojo | Plan B de interpolación; si persiste, parar e informar con datos |
| `detect()` > 5 ms | S1 | S1-11 en rojo | Optimizar FFT (tablas, tipado), reducir W a 2048 fuera del modo grave |
| Diferencias de Safari iOS con AudioWorklet / sampleRate | S2 | Prueba manual | Parametrización por `sampleRate`; *workarounds* documentados en ARCH |
| WebKit/Firefox en Playwright no permiten la inyección de micrófono | S4 | S4-06 | El helper `addInitScript` no depende de flags; si un motor falla, se marca como `test.fixme` con un ticket y se informa |
| Prefetch de segmentos RSC en export estático: el cliente pide `ruta/__next.ruta.__PAGE__.txt` pero el build escribe `ruta/__next.ruta/__PAGE__.txt` (404 inocuo, Next cae al payload completo) | S4 | S4-05 | El Service Worker / hosting reescribe `__next.<seg>.<file>` → `__next.<seg>/<file>`; verificar en `offline.spec.ts` |
| Playwright WebKit para Windows no tiene Web Audio ni `mediaDevices` | S4 | S4-06 | Proyecto WebKit con `grepInvert: /@audio/` (solo pruebas sin audio); Safari real (iOS 16+) se verifica manualmente |
| Versiones mayores nuevas del stack (Next 16, Vitest 5, TS 7) con *breaking changes* | S1 | S1-01 | Consultar la documentación vigente (ctx7) antes de configurar; fijar las versiones exactas |

---

## 7. Estado de ejecución

| Sprint | Estado | Fecha cierre | Notas |
|---|---|---|---|
| Sprint 1 — Core DSP | ✅ Completado (pendiente de aprobación) | 2026-12-29 | ADR-02 revisada (NSDF continua); criterio de ruido redefinido sobre la mediana de 300 ms (aprobado) |
| Sprint 2 — Audio Engine & Tuner UI | ✅ Completado (pendiente de aprobación y prueba manual con instrumento real) | 2026-12-29 | Smoke headless (Chromium, micro simulado): latencia p95 12–15 ms, 0 long tasks, 0 frames > 20 ms en 10 s |
| Sprint 3 — Harmonica Tester | ✅ Completado (pendiente de aprobación y prueba con armónica real) | 2026-12-29 | Smoke headless: CA-H01, resaltado doble G4, diagnóstico de 20 lengüetas con fallos inyectados (+20 ¢ y silencio) y exportación PNG/JSON. Preset `harmonica` ampliado a C3 (cromática 16). Regla de rearme añadida a RF-H31 |
| Sprint 4 — PWA, calibración y E2E | ✅ Completado | 2026-12-29 | 106 E2E en verde (Chromium móvil/escritorio, Firefox, WebKit sin audio, fake capture). Hallazgos corregidos: recarga del SW en la primera instalación, desbordamiento horizontal del menú a 360 px, nombres accesibles de cuerdas (WCAG 2.5.3). Lighthouse no ejecutado (manual) |
| Sprint 5 — CI/CD y GitHub Pages | 🚧 En curso | — | — |

---

**Próximo paso:** aprobación de este plan → inicio del **Sprint 1** (primera tarea: S1-01, andamiaje del proyecto).
