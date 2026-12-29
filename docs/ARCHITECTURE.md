# ARCHITECTURE — Afinador Cromático Universal y Probador de Armónicas

| Campo | Valor |
|---|---|
| Versión | 1.0 (borrador para aprobación) |
| Fecha | 2026-12-29 |
| Fase | 2 — Arquitectura de software |
| Base | [`SPEC.md`](SPEC.md) v1.0 (aprobada) |

---

## 1. Vista general

La aplicación es una **SPA estática** (Next.js App Router con `output: 'export'`). **No tiene servidor**: todo el procesamiento ocurre en el navegador y el audio nunca sale del dispositivo (RNF-06).

```
┌───────────────────────────── Navegador ─────────────────────────────┐
│                                                                      │
│  Hilo principal (React)                 Hilo de audio (AudioWorklet) │
│  ┌──────────────────────┐   port msg   ┌──────────────────────────┐  │
│  │ UI (components/)     │◀─────────────│ PitchProcessor           │  │
│  │  ▲  rAF 60 FPS       │  {f, clarity,│  ring buffer → MPM       │  │
│  │  │                   │   rms, t}    │  (src/dsp, puro)         │  │
│  │ state/ (stores)      │─────────────▶│                          │  │
│  │  ▲                   │  config msg  └──────────────────────────┘  │
│  │ ReadingPipeline      │                                            │
│  │ (src/dsp: EMA, nota, │      Service Worker: precache del build    │
│  │  estabilidad)        │      → funcionamiento offline (RNF-05)     │
│  │ instruments/ (tablas)│                                            │
│  └──────────────────────┘                                            │
└──────────────────────────────────────────────────────────────────────┘
```

**Capas y dependencias permitidas** (las flechas indican "puede importar"):

```
app/ ──▶ components/ ──▶ state/ ──▶ audio/ ──▶ dsp/
                │            │                  ▲
                └────────────┴──▶ instruments/ ─┘
lib/  ◀── cualquiera
```
- `dsp/` e `instruments/` son **puros**: sin React, DOM ni Web Audio. Solo dependen entre sí (`instruments → dsp`) y de `lib/`.
- `audio/` es la única capa que toca `AudioContext`, `getUserMedia` y `AudioWorkletNode`.
- `components/` no contiene matemática ni tablas: las pide a `instruments/` y `dsp/`.
- Esta regla se refuerza con ESLint (`no-restricted-imports` por carpeta).

---

## 2. Diagrama de flujo de audio

### 2.1 Grafo de detección

```
getUserMedia({ audio: {
  echoCancellation: false,     ◀── obligatorio: el procesado de voz
  noiseSuppression: false,         del navegador distorsiona el pitch
  autoGainControl: false,
  channelCount: 1 } })
        │
        ▼
MediaStreamAudioSourceNode
        │
        ▼
GainNode  (inputGain, 0–24 dB; por defecto 0 dB)
        │
        ▼
BiquadFilterNode  type="highpass"  (DC / sub-sónico, según preset)
        │
        ▼
BiquadFilterNode  type="lowpass"   (según preset; "bypass" = f ≥ Nyquist·0.9)
        │
        ├──────────────────────────▶ AnalyserNode (solo si RF-U04 está activo; fftSize 4096)
        ▼
AudioWorkletNode "pitch-processor"
   numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1]
        │
        ▼
GainNode (gain = 0)  ──▶ destination     ◀── mantiene el nodo "tirado" por el
                                             render graph en todos los navegadores;
                                             no se oye nada
```

### 2.2 Presets de filtro por contexto (RF-T04, RF-T14)

| Preset | High-pass | Low-pass | Ventana | Rango esperado |
|---|---|---|---|---|
| `chromatic` | 25 Hz | bypass | 4096 | C0–B8 (garantía B0–C8) |
| `guitar` (6 cuerdas) | 50 Hz | 1500 Hz | 2048 | C2–E4 + armónicos |
| `guitar-extended` (7/8) | 35 Hz | 1500 Hz | 4096 | F#1–E4 |
| `bass` (4/5/6) | 25 Hz | 400 Hz | 4096 | B0–C3 |
| `harmonica` | 90 Hz | bypass | 2048 | C3–F#7 (130.8–2960 Hz; cromática 16 incluida) |

Los filtros son Butterworth de 2.º orden (`Q = 0.7071`). Al cambiar de preset se usa `setTargetAtTime` (τ = 20 ms) para evitar clics y transitorios que confundan al detector.

### 2.3 Grafo del tono de referencia (RF-U05)

```
OscillatorNode (type: "sine" | "triangle", frequency = f(n) con A4 activo)
        │
        ▼
GainNode (envolvente: linearRamp 0 → vol en 20 ms; vol → 0 en 20 ms al parar)
        │
        ▼
destination
```
Mientras el tono suena, el `AudioEngine` envía `{ type: "mute", value: true }` al worklet y la UI muestra "tono de referencia activo". Al terminar el *fade-out* se espera 100 ms más antes de reanudar la detección (cola de reverberación del altavoz).

### 2.4 Ciclo de vida del `AudioEngine` (`src/audio/engine.ts`)

```
idle ──start()──▶ requesting-permission ──ok──▶ running ◀──resume()── suspended
  ▲                     │ denied / notfound / busy        │ stop()        ▲
  │                     ▼                                 ▼               │
  └──────────────── error(kind) ◀──────────────────── stopping      visibilitychange
```
- `AudioContext` se crea **dentro del gesto del usuario** (requisito de iOS Safari) con `latencyHint: "interactive"` y la `sampleRate` nativa del dispositivo (no se fuerza). Todo el DSP recibe `sampleRate` como parámetro.
- `audioContext.audioWorklet.addModule("/worklets/pitch-processor.js")` se llama una sola vez por contexto.
- Errores tipados: `"denied" | "not-found" | "busy" | "insecure-context" | "unsupported"`. Se muestran con la pantalla de RF-U06.
- Con `visibilitychange → hidden`, el contexto se suspende y las pistas siguen abiertas. Al volver se reanuda.

---

## 3. Motor de detección de pitch

### 3.1 Elección del algoritmo: **McLeod Pitch Method (MPM)**

| Criterio | YIN | MPM | Decisión |
|---|---|---|---|
| Medida de confianza | `1 − CMNDF` (aceptable) | Pico de NSDF ∈ [−1, 1], directo como claridad | MPM |
| Coste con ventana 4096 | Diferencia O(W·τ) ≈ 8 M ops/hop (lenta en móvil) | NSDF vía autocorrelación FFT O(N log N) | MPM |
| Errores de octava | Umbral absoluto | Selección de *key maxima* con constante `k` | Empate |
| Comportamiento con fundamental débil (bajo) | Bueno | Bueno con `k ≈ 0.9` | Empate |

> Con ventana 4096 a 48 kHz, una YIN directa calculada cada hop de 10.7 ms costaría ~800 M multiplicaciones/s, inviable en móviles de gama media. MPM con FFT baja a ~1–2 ms por análisis.

**Implementación MPM (todo en `src/dsp/`):**

1. **Autocorrelación por FFT** (`autocorrelation.ts`): *zero-padding* a `2W`, FFT radix-2 real → `|X|²` → IFFT → `r(τ)`. La FFT (`fft.ts`) es propia, iterativa y *in place*, con tablas de *twiddles* y *bit-reversal* precalculadas por tamaño.
2. **Término `m(τ)`** incremental: `m(0) = 2·Σx²`, `m(τ) = m(τ−1) − x[τ−1]² − x[W−τ]²`.
3. **NSDF**: `n(τ) = 2·r(τ) / m(τ)`, con `τ ∈ [τ_min, τ_max]` acotado por el preset (`τ_min = sr / f_max`, `τ_max = min(sr / f_min, W/2)`).
4. **Key maxima**: el máximo positivo entre cada par de cruces por cero ascendente/descendente.
5. **NSDF continua** (ADR-02, revisada en el Sprint 1): se conserva el espectro de potencia `P_k` de la FFT y se evalúa `r(τ) = (1/N)·[P_0 + 2·Σ P_k cos(2πkτ/N) + P_{N/2} cos(πτ)]` en **lags fraccionarios** (recurrencia de Chebyshev, O(N/2), sin asignaciones). `m(τ)` se interpola linealmente. Es interpolación limitada en banda: exacta salvo por efectos de ventana.
6. **Refinamiento de cada candidato** por búsqueda de sección áurea en `[t−1, t+1]` (40 iteraciones → ~1e-8 muestras). Da la posición **y la altura** reales del pico.
7. **Selección**: el primer key maximum cuya altura refinada alcanza `k · n_max` (`k = 0.9`). La **claridad** es esa altura. Para acotar el coste: solo se refinan los lóbulos cuya altura muestreada está a menos de 0.3 del umbral (déficit máximo medido por submuestreo ≈ 0.2), con un máximo de 8 refinamientos por frame; si el lóbulo más alto queda por debajo de 0.5 (claridad mínima configurable) se devuelve como lectura de baja claridad sin escanear.
8. **Salida**: `f = sampleRate / τ`.

> **Resultado del Sprint 1:** la interpolación parabólica daba ≤ 0.16 ¢ hasta la octava 6, pero en C7–C8 con armónicos hasta ~21 kHz los picos de la NSDF quedan **submuestreados** (en C8, τ₀ = 11.47 tiene muestras 0.757/0.688 frente a un pico real ≈ 1). Eso provocaba **errores de octava** en la selección, no errores finos. La NSDF continua (pasos 5–7) corrige ambos problemas y deja obsoleto el refinamiento multi-periodo previsto originalmente.

### 3.2 Dimensionado de ventanas (RN-07)

| Nota | f (Hz) | Periodo (ms) | Lag @48 kHz (muestras) | Lag @44.1 kHz |
|---|---|---|---|---|
| C0 | 16.35 | 61.16 | 2935.5 | 2697.0 |
| **B0** | **30.87** | **32.40** | **1555.0** | **1428.7** |
| E1 | 41.20 | 24.27 | 1165.0 | 1070.3 |
| E2 | 82.41 | 12.13 | 582.5 | 535.2 |
| A4 | 440.00 | 2.27 | 109.1 | 100.2 |
| C7 | 2093.00 | 0.48 | 22.9 | 21.1 |
| F#7 | 2959.96 | 0.34 | 16.2 | 14.9 |
| **C8** | **4186.01** | **0.24** | **11.5** | **10.5** |
| B8 | 7902.13 | 0.13 | 6.1 | 5.6 |

- La ventana de 4096 admite `τ_max = 2048` → f mínima ≈ 23.4 Hz @48 kHz. Con eso B0 (1555) cabe con margen. **C0–A#0** queda fuera del rango garantizado (RN-06) y por debajo de ~23 Hz no se detecta. Es un comportamiento documentado.
- La ventana de 2048 admite `τ_max = 1024` → f mínima ≈ 47 Hz, suficiente para guitarra de 6 cuerdas (C2 en Drop C = 65.41 Hz) y armónica.

### 3.3 `PitchProcessor` (AudioWorklet, `src/audio/worklet/pitch-processor.ts`)

```
process(inputs):   // cuanto de 128 muestras
  copia input[0][0] → ringBuffer (Float32Array, capacidad 8192)
  samplesSinceHop += 128
  if samplesSinceHop >= HOP (512):
     samplesSinceHop -= HOP
     window ← últimas W muestras del ring (copia a un Float32Array preasignado)
     rms ← sqrt(mean(window²)); rmsDb ← 20·log10(rms)
     if muted or rmsDb < gateDb:  post { type:"silence", rmsDb, t }
     else:
        { tau, clarity } ← mpm.detect(window)     // sin asignar memoria
        if clarity < clarityThreshold or tau inválido: post { type:"unclear", rmsDb, clarity, t }
        else: post { type:"pitch", frequency, clarity, rmsDb, t }
  return true
```
- `t = currentTime` al final del hop (se usa para medir latencia, §7.3).
- **Mensajes de entrada** (`port.onmessage`): `configure { windowSize, fMin, fMax, k, clarityThreshold, gateDb }` y `mute { value }`. Al reconfigurar se reasignan los buffers **una sola vez**, fuera del camino caliente.
- **Asignación de memoria cero** en el bucle de hop. Un test de Vitest verifica que `detect()` no crea arrays (instrumentado con un contador de asignaciones en el pool).

### 3.4 Empaquetado del worklet

Los worklets se cargan por URL y no pasan por el bundler de Next. Se usa un script de build:

```
src/audio/worklet/pitch-processor.ts  (importa src/dsp/*)
        │  esbuild --bundle --format=esm --target=es2022 --minify
        ▼
public/worklets/pitch-processor.js    (generado, en .gitignore)
```
- `npm run build:worklet` se ejecuta en `predev` y `prebuild`. En desarrollo, `esbuild --watch` corre en paralelo.
- Ventaja: **el mismo código de `src/dsp`** se prueba en Vitest (Node) y se ejecuta en el worklet.

### 3.5 `ReadingPipeline` (hilo principal, `src/dsp/reading-pipeline.ts`, puro)

Transforma los mensajes crudos en una **lectura de UI**:

```
raw msg ──▶ noteFromFrequency(f, A4)            → { midi, cents, name, octave }
        ──▶ target resolver (inyectable):
              chromatic: nota más cercana
              guided:    cuerda más cercana / cuerda fija (RF-T11/T12)
              harmonica: lengüeta/bend objetivo (RF-H20)
        ──▶ EMA sobre cents (α; se reinicia al cambiar el objetivo o tras >200 ms de silencio) (RN-04)
        ──▶ StabilityTracker (ventana deslizante de 300 ms: media, desviación típica, mediana) (RN-05, RF-H31)
        ──▶ Reading { status, frequency, target, centsRaw, centsSmoothed, stable, inTune, t }
```
- El tiempo se **inyecta** (`now: number`) para que se pueda probar de forma determinista.
- El pipeline es una clase con estado mínimo y sin dependencias del DOM.

---

## 4. Estado y renderizado (60 FPS)

### 4.1 Dos canales de actualización

| Canal | Frecuencia | Mecanismo | Consumidores |
|---|---|---|---|
| **Continuo** (ángulo de aguja, fase del estrobo, medidor de bend) | Cada frame | `liveReadingRef` mutable + bucle `requestAnimationFrame` que escribe `style.transform` / Canvas **directamente**, sin re-render de React | `Needle`, `Strobe`, `BendMeter`, `Waveform` |
| **Discreto** (nota, cuerda objetivo, estados de cuerda/lengüeta, errores) | Solo cuando cambia | Store Zustand con selectores finos | Resto de la UI |

Así React no se re-renderiza a 90 Hz (frecuencia de mensajes del worklet). La aguja interpola entre lecturas en cada frame con un *spring* crítico (constante de tiempo 60 ms) para que el movimiento sea fluido a 60 FPS.

### 4.2 Stores (`src/state/`, Zustand 5)

| Store | Contenido | Persistencia |
|---|---|---|
| `settings` | `a4`, `gateDb`, `clarityThreshold`, `emaAlpha`, `display: "needle"\|"strobe"`, `theme`, `temperament`, `showSpectrum`, `inputGainDb` | `localStorage` (middleware `persist`, versionado con `migrate`) |
| `engine` | estado del `AudioEngine` (§2.4), error, `sampleRate`, latencia medida | No |
| `tuner` | `mode`, `instrumentId`, `tuningId`, `lockedString`, estado por cuerda | `instrumentId` / `tuningId` sí |
| `harmonica` | modelo (`diatonic`/`chromatic12`/`chromatic16`), tonalidad, slide, celda seleccionada, sesión de diagnóstico | modelo / tonalidad sí. La sesión se guarda en `sessionStorage` |

Un cambio en `settings` relevante para el DSP (`gateDb`, `clarityThreshold`) se propaga al worklet mediante una suscripción en `audio/engine.ts`.

---

## 5. Modelo de dominio (`src/instruments/`, puro)

```ts
type Midi = number;                         // integer MIDI note number

interface StringedTuning {
  id: TuningId;                             // "guitar6-standard", "bass5-standard", …
  instrument: InstrumentId;                 // "guitar6" | "guitar7" | "guitar8" | "bass4" | "bass5" | "bass6"
  label: string;                            // UI label (es)
  strings: readonly Midi[];                 // low → high, e.g. [40,45,50,55,59,64]
  filterPreset: FilterPresetId;
}

type HarmonicaKey = "G"|"Ab"|"A"|"Bb"|"B"|"C"|"Db"|"D"|"Eb"|"E"|"F"|"F#";
type ReedAction = "blow" | "draw";

interface Reed {
  hole: number;                             // 1-based
  action: ReedAction;
  slide: boolean;                           // always false for diatonic
  midi: Midi;
  degree: number;                           // semitones above key root, mod 12 (for temperament)
}

interface Bend { hole: number; action: ReedAction; steps: 1 | 2 | 3; midi: Midi }

interface HarmonicaLayout {
  model: "diatonic" | "chromatic12" | "chromatic16";
  key: HarmonicaKey;
  reeds: readonly Reed[];                   // 20 / 48 / 64 (CA-H06)
  bends: readonly Bend[];                   // derived from RN-H01; empty for chromatic
}

type TemperamentId = "equal" | "just5" | "just7";
type Temperament = (reed: Reed) => number;  // offset in cents vs ET (RN-H03)
```

**Funciones clave:**

| Módulo | Función | Requisito |
|---|---|---|
| `tunings/catalog.ts` | `TUNINGS: readonly StringedTuning[]` (14 afinaciones) | §3.3 |
| `tunings/resolve.ts` | `nearestString(f, tuning, a4) → { index, cents }` | RF-T11 |
| `harmonica/richter.ts` | `buildRichter(key) → HarmonicaLayout` (base C + offset RN-H02) | RF-H01 |
| `harmonica/bends.ts` | `deriveBends(blow, draw, hole) → Bend[]` | RN-H01 |
| `harmonica/chromatic.ts` | `buildChromatic(holes: 12 \| 16) → HarmonicaLayout` | RN-H04 |
| `harmonica/temperament.ts` | `TEMPERAMENTS: Record<TemperamentId, Temperament>`, calculados desde razones | RN-H03 |
| `harmonica/targets.ts` | `targetFrequency(reed, a4, temperament) → Hz` | RN-H03 |
| `harmonica/bend-classifier.ts` | `classifyBend(f, hole, layout, a4) → { kind, steps?, cents } \| "out-of-hole"` | RF-H20…H22 |
| `harmonica/reed-check.ts` | Máquina de estados del diagnóstico (§5.1) | RF-H30…H33 |
| `harmonica/report.ts` | `buildReport(session) → ReedReport`, `toJSON(report)` (con `schemaVersion: 1`) | RF-H33, RF-H34 |

### 5.1 Máquina de estados del diagnóstico de lengüetas

```
            start(reed)
   pending ───────────▶ listening ──(lectura estable ≥300 ms, σ<3¢)──▶ measured(Δ¢ → estado)
      ▲                     │                                               │
      │                     ├──(3 s sin lectura válida)──▶ blocked          │
      │                     └──(pitch fuera de ±50¢ sostenido 300 ms)──▶ blocked
      │                                                                     │
      └────────────── retry(reed) ◀────────────── next() avanza al siguiente pendiente
```
- Es un reducer puro: `(state, event: { type, now, reading? }) → state`. El tiempo es inyectado.
- **Rearme** (`armed`): tras un avance automático se ignoran las lecturas hasta el primer frame de silencio o sin claridad; las acciones del usuario (empezar, repetir, saltar) arman de inmediato. Evita acreditar a la lengüeta siguiente una nota compartida que sigue sonando.
- Clasificación (RF-H32): `|Δ| ≤ 5 → optimal`, `≤ 10 → acceptable`, `> 10 → out-of-tune`, sin lectura → `blocked`. Δ se mide contra `targetFrequency` con el temperamento activo.
- Orden: (hole 1 blow, hole 1 draw, …). En cromáticas sigue un segundo recorrido con el slide dentro.

### 5.2 Exportación del reporte

- **JSON**: `ReedReport` serializado: `{ schemaVersion, createdAt, model, key, a4, temperament, reeds: [{ hole, action, slide, midi, targetHz, measuredHz?, cents?, status }] , summary }`.
- **PNG**: se dibuja directamente en un `<canvas>` con la API Canvas 2D (`components/harmonica/report-canvas.ts`) y se exporta con `canvas.toBlob("image/png")`. No se usan librerías tipo html2canvas.

---

## 6. Tablas matemáticas MIDI → Hz

$$f(n) = A_4 \times 2^{\frac{n - 69}{12}} \qquad n = 69 + 12\log_2\!\left(\frac{f}{A_4}\right) \qquad \text{cents} = 1200\log_2\!\left(\frac{f}{f_{\text{ref}}}\right)$$

La implementación vive en `src/dsp/note-math.ts`: `midiToFrequency(n, a4)`, `frequencyToMidi(f, a4)` (con decimales), `noteFromFrequency(f, a4)`, `centsBetween(f, fRef)`, `noteName(midi, preferFlats)`.

### 6.1 Tabla completa C0–B8 @ A4 = 440 Hz (Hz, MIDI en subíndice)

| Oct | C | C# | D | D# | E | F | F# | G | G# | A | A# | B |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 16.35 <sub>12</sub> | 17.32 <sub>13</sub> | 18.35 <sub>14</sub> | 19.45 <sub>15</sub> | 20.60 <sub>16</sub> | 21.83 <sub>17</sub> | 23.12 <sub>18</sub> | 24.50 <sub>19</sub> | 25.96 <sub>20</sub> | 27.50 <sub>21</sub> | 29.14 <sub>22</sub> | 30.87 <sub>23</sub> |
| 1 | 32.70 <sub>24</sub> | 34.65 <sub>25</sub> | 36.71 <sub>26</sub> | 38.89 <sub>27</sub> | 41.20 <sub>28</sub> | 43.65 <sub>29</sub> | 46.25 <sub>30</sub> | 49.00 <sub>31</sub> | 51.91 <sub>32</sub> | 55.00 <sub>33</sub> | 58.27 <sub>34</sub> | 61.74 <sub>35</sub> |
| 2 | 65.41 <sub>36</sub> | 69.30 <sub>37</sub> | 73.42 <sub>38</sub> | 77.78 <sub>39</sub> | 82.41 <sub>40</sub> | 87.31 <sub>41</sub> | 92.50 <sub>42</sub> | 98.00 <sub>43</sub> | 103.83 <sub>44</sub> | 110.00 <sub>45</sub> | 116.54 <sub>46</sub> | 123.47 <sub>47</sub> |
| 3 | 130.81 <sub>48</sub> | 138.59 <sub>49</sub> | 146.83 <sub>50</sub> | 155.56 <sub>51</sub> | 164.81 <sub>52</sub> | 174.61 <sub>53</sub> | 185.00 <sub>54</sub> | 196.00 <sub>55</sub> | 207.65 <sub>56</sub> | 220.00 <sub>57</sub> | 233.08 <sub>58</sub> | 246.94 <sub>59</sub> |
| 4 | 261.63 <sub>60</sub> | 277.18 <sub>61</sub> | 293.66 <sub>62</sub> | 311.13 <sub>63</sub> | 329.63 <sub>64</sub> | 349.23 <sub>65</sub> | 369.99 <sub>66</sub> | 392.00 <sub>67</sub> | 415.30 <sub>68</sub> | 440.00 <sub>69</sub> | 466.16 <sub>70</sub> | 493.88 <sub>71</sub> |
| 5 | 523.25 <sub>72</sub> | 554.37 <sub>73</sub> | 587.33 <sub>74</sub> | 622.25 <sub>75</sub> | 659.26 <sub>76</sub> | 698.46 <sub>77</sub> | 739.99 <sub>78</sub> | 783.99 <sub>79</sub> | 830.61 <sub>80</sub> | 880.00 <sub>81</sub> | 932.33 <sub>82</sub> | 987.77 <sub>83</sub> |
| 6 | 1046.50 <sub>84</sub> | 1108.73 <sub>85</sub> | 1174.66 <sub>86</sub> | 1244.51 <sub>87</sub> | 1318.51 <sub>88</sub> | 1396.91 <sub>89</sub> | 1479.98 <sub>90</sub> | 1567.98 <sub>91</sub> | 1661.22 <sub>92</sub> | 1760.00 <sub>93</sub> | 1864.66 <sub>94</sub> | 1975.53 <sub>95</sub> |
| 7 | 2093.00 <sub>96</sub> | 2217.46 <sub>97</sub> | 2349.32 <sub>98</sub> | 2489.02 <sub>99</sub> | 2637.02 <sub>100</sub> | 2793.83 <sub>101</sub> | 2959.96 <sub>102</sub> | 3135.96 <sub>103</sub> | 3322.44 <sub>104</sub> | 3520.00 <sub>105</sub> | 3729.31 <sub>106</sub> | 3951.07 <sub>107</sub> |
| 8 | 4186.01 <sub>108</sub> | 4434.92 <sub>109</sub> | 4698.64 <sub>110</sub> | 4978.03 <sub>111</sub> | 5274.04 <sub>112</sub> | 5587.65 <sub>113</sub> | 5919.91 <sub>114</sub> | 6271.93 <sub>115</sub> | 6644.88 <sub>116</sub> | 7040.00 <sub>117</sub> | 7458.62 <sub>118</sub> | 7902.13 <sub>119</sub> |

> Esta tabla es **documentación y oráculo de tests**. El código no la contiene: calcula cada valor con `midiToFrequency`. `tests/dsp/note-math.test.ts` valida las 108 entradas con tolerancia de 0.005 Hz.

### 6.2 Efecto de la calibración

Multiplicar A4 por `r` multiplica todas las frecuencias por `r`, lo que equivale a un desplazamiento uniforme de `1200·log2(r)` cents. Referencias: A4 = 432 → −31.77 ¢ · A4 = 445 → +19.56 ¢ respecto a 440.

---

## 7. Estrategia de pruebas

### 7.1 Unitarias (Vitest, `tests/dsp`, `tests/instruments`)

| Suite | Cobertura |
|---|---|
| `note-math.test.ts` | Tabla §6.1 completa, ida y vuelta f↔MIDI, cents, A4 = 432/440/445 |
| `fft.test.ts` | FFT contra DFT ingenua (tamaños 256–8192, error < 1e-4); Parseval |
| `mpm.accuracy.test.ts` | **Matriz de precisión**: todas las notas B0–C8 (86 notas) × {senoide, armónicos 2–6, fundamental débil} × {44.1, 48 kHz} × desafinación {−37, 0, +23 ¢} → `|error| ≤ 1 ¢`. Casos explícitos: B0 30.87 Hz y C7 2093 Hz (Sprint 1) |
| `mpm.robustness.test.ts` | **Ruido** (criterio aprobado el 2026-12-29), medido sobre la lectura mostrada (mediana de 300 ms del `ReadingPipeline`): SNR 30 dB → ±1 ¢ (p95); SNR 20 dB → ±1.5 ¢ (p95); sin errores groseros (> 50 ¢) en ningún frame. Motivo: ±1 ¢ por frame a 20 dB está por debajo de la cota de Cramér–Rao en B0 (σ ≈ 0.57 ¢ con W = 4096). Además: 0 errores de octava (RNF-03), silencio → sin lectura, ruido puro → claridad < umbral |
| `mpm.performance.test.ts` | `detect()` con ventana 4096 en < 5 ms (mediana sobre 200 ejecuciones) y sin asignaciones |
| `reading-pipeline.test.ts` | EMA, reinicio por cambio de nota o silencio, estabilidad 300 ms, `inTune` |
| `tunings.test.ts` | Las 14 afinaciones contra SPEC §3.3; `nearestString` (CA-T05) |
| `richter.test.ts` / `bends.test.ts` | 12 tonalidades, tabla §4.2, regla de bends, extremos G3/F#7 (CA-H02) |
| `chromatic.test.ts` | 48 / 64 lengüetas, extremos C3/C4–C#7 |
| `temperament.test.ts` | Offsets de §4.4 a ±0.01 ¢ |
| `reed-check.test.ts` | Máquina de estados: umbrales 5/10, timeout 3 s, fuera de ±50 ¢ (CA-H03…H06) |

**Generadores de señal** (`tests/fixtures/signals.ts`): `sine(f, sr, n, phase)`, `harmonic(f, sr, n, amps[])`, `whiteNoise(n, seed)` (PRNG mulberry32 con semilla), `mix()`, `toDbfs()`. Las fases son aleatorias con semilla, para no ajustar el detector a una fase concreta.

### 7.2 E2E (Playwright, `tests/e2e`)

- **Inyección de audio determinista**: `page.addInitScript` (helper `tests/e2e/helpers/fake-mic.ts`) reemplaza `navigator.mediaDevices.getUserMedia` por una función que devuelve el `MediaStream` de un `OscillatorNode` o de ruido blanco → `MediaStreamAudioDestinationNode`. El test cambia frecuencia y ganancia con `setTone()`/`setGain()`. **No hay ningún hook en el código de la app**: todo vive en el test.
- **Prueba de humo complementaria en Chromium** con `--use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<wav>` (WAV sintético generado por `scripts/gen-wav.ts`).
- Escenarios: CA-T01…T06, CA-H01…H06, permiso denegado (RF-U06), cambio de A4, offline (`context.setOffline(true)` tras la primera carga → la app sigue funcionando).
- Proyectos: `chromium-mobile` (360×740), `chromium-desktop` (1280×800), `firefox-desktop` (1280×800), `webkit-mobile` (360×740, sin pruebas `@audio`: Playwright WebKit para Windows no tiene Web Audio) y `chromium-fake-capture`. `offline` y `latency` solo en Chromium.
- Servidor de pruebas: `scripts/serve-out.mjs` (resuelve `ruta.html` y el *quirk* de segmentos RSC).

### 7.3 Medición de latencia (RNF-01)

- El worklet marca `t = currentTime` al final del hop. El hilo principal registra `audioContext.currentTime` al recibir el mensaje y `performance.now()` al pintar el frame que la consume. Con eso: `latencia = (ctx.currentTime_recepción − t) + (pintado − recepción)`.
- Hay un overlay de depuración (`?debug=1`) con p50/p95. El E2E falla si p95 > 50 ms en Chromium.

---

## 8. PWA y despliegue

| Elemento | Decisión |
|---|---|
| Export | `next.config.ts` → `output: "export"`. Genera `out/` estático, desplegable en cualquier hosting HTTPS. |
| Manifest | `src/app/manifest.ts` (`MetadataRoute.Manifest`): `display: "standalone"`, `theme_color` oscuro, iconos 192/512 + *maskable* en `public/icons/`. |
| Service Worker | `public/sw.js` **propio** (sin plugin). Tras `next build`, el script `scripts/build-sw.ts` recorre `out/`, genera el manifiesto de precache con hashes y lo inyecta en `out/sw.js`. Estrategia: *precache* del shell + *cache-first* para `/_next/static/**` y `/worklets/**`. Versionado por hash del build; `skipWaiting` solo tras confirmar el usuario ("Nueva versión disponible"). |
| Registro | `src/components/pwa/sw-register.tsx` (client component), solo en producción. |
| Wake Lock | `navigator.wakeLock.request("screen")` en modo escenario (RF-U03), con *fallback* silencioso. |
| Hosting | **GitHub Pages** como sitio de proyecto: la app vive bajo `/AppAfinador` (ADR-11). |
| Base path | `NEXT_PUBLIC_BASE_PATH` (vacío en local, `/AppAfinador` en CI) → `basePath` de Next. Next solo prefija `next/link` y `/_next/*`; el resto de URLs absolutas a `public/` pasan por `withBase()` (`src/lib/base-path.ts`): worklet, registro del SW (con `scope`), manifest (`start_url`, `scope`, iconos) e iconos del `<head>`. El SW deduce su base de `registration.scope`; `build-sw.mjs` prefija la lista de precache. |

### 8.1 CI/CD (RNF-09) — `.github/workflows/ci.yml`

```
push / pull_request
   │
   ▼
quality ── npm ci → typecheck → lint → test:coverage
   │
   ▼
e2e ────── build con NEXT_PUBLIC_BASE_PATH=/AppAfinador → Playwright (Chromium, Firefox, WebKit)
   │         contra serve-out con BASE_PATH=/AppAfinador → sube out/ como artefacto de Pages
   ▼  (solo push a master)
deploy ─── actions/deploy-pages → https://cbedoyaramirez.github.io/AppAfinador/
```

En Linux el WebKit de Playwright sí tiene Web Audio, así que en CI también corren las pruebas `@audio` en WebKit; en Windows se excluyen.

---

## 9. Estructura de carpetas (detallada)

```
Afinador/
├── CLAUDE.md
├── next.config.ts                 output: "export"
├── tsconfig.json                  strict + noUncheckedIndexedAccess + exactOptionalPropertyTypes
├── eslint.config.mjs              flat config + no-restricted-imports por capa
├── vitest.config.ts               environment: node; coverage v8
├── playwright.config.ts           webServer: serve out/; 3 navegadores
├── docs/  SPEC.md · ARCHITECTURE.md · PLAN.md
├── scripts/
│   ├── build-worklet.ts           esbuild → public/worklets/pitch-processor.js
│   ├── build-sw.ts                precache manifest → out/sw.js
│   └── gen-wav.ts                 synthetic WAV fixtures for Chromium fake capture
├── public/
│   ├── icons/                     192, 512, maskable
│   ├── worklets/                  (generated, gitignored)
│   └── sw.js                      service worker template
├── src/
│   ├── app/
│   │   ├── layout.tsx             theme, fonts, SW register
│   │   ├── manifest.ts
│   │   ├── page.tsx               home: Tuner / Harmonica
│   │   ├── tuner/page.tsx
│   │   ├── harmonica/page.tsx
│   │   └── settings/page.tsx
│   ├── components/
│   │   ├── tuner/                 Needle.tsx, Strobe.tsx, NoteReadout.tsx, StringSelector.tsx, TuningPicker.tsx
│   │   ├── harmonica/             HoleMap.tsx, BendMeter.tsx, ReedCheckWizard.tsx, ReedReport.tsx, report-canvas.ts
│   │   ├── audio/                 MicPermissionGate.tsx, ReferenceTone.tsx, Spectrum.tsx, Waveform.tsx
│   │   ├── pwa/                   sw-register.tsx, UpdatePrompt.tsx
│   │   └── ui/                    Button, Slider, Segmented, StatusBadge (always icon + text)
│   ├── dsp/                       ── PURE ──
│   │   ├── note-math.ts
│   │   ├── fft.ts
│   │   ├── autocorrelation.ts
│   │   ├── mpm.ts                 McLeodPitchDetector (preallocated buffers)
│   │   ├── interpolation.ts       parabolic (cheap lobe heights)
│   │   ├── level.ts               rms, dBFS
│   │   ├── ema.ts
│   │   ├── stability.ts           sliding 300 ms window: mean, std, median
│   │   ├── reading-pipeline.ts
│   │   └── types.ts
│   ├── audio/
│   │   ├── engine.ts              AudioEngine (lifecycle §2.4)
│   │   ├── graph.ts               node graph + filter presets §2.2
│   │   ├── permissions.ts         getUserMedia + typed errors
│   │   ├── tone-generator.ts      §2.3
│   │   ├── messages.ts            worklet ⇄ main message types (shared)
│   │   └── worklet/pitch-processor.ts
│   ├── instruments/               ── PURE ──
│   │   ├── tunings/               catalog.ts, resolve.ts, types.ts
│   │   └── harmonica/             richter.ts, chromatic.ts, bends.ts, temperament.ts,
│   │                              targets.ts, bend-classifier.ts, reed-check.ts, report.ts, types.ts
│   ├── state/                     settings.ts, engine.ts, tuner.ts, harmonica.ts
│   └── lib/                       clamp.ts, format.ts (Hz/cents), assert.ts
└── tests/
    ├── fixtures/                  signals.ts, prng.ts
    ├── dsp/                       note-math, fft, mpm.accuracy, mpm.robustness, mpm.performance, reading-pipeline
    ├── instruments/               tunings, richter, bends, chromatic, temperament, reed-check, report
    └── e2e/                       tuner.spec.ts, harmonica.spec.ts, permissions.spec.ts, offline.spec.ts, helpers/fake-mic.ts
```

---

## 10. Registro de decisiones (ADR resumido)

| # | Decisión | Motivo | Alternativa descartada |
|---|---|---|---|
| ADR-01 | **MPM** con NSDF vía FFT | Coste O(N log N) con ventana 4096; claridad nativa | YIN directo (demasiado costoso en móvil) |
| ADR-02 | Refinamiento sobre la NSDF continua (r evaluada desde el espectro de potencia) + sección áurea | Picos submuestreados en C7–C8: corrige altura (errores de octava) y posición; ~1e-8 muestras | Solo parabólica (errores de octava en C8); multi-periodo (no corrige la selección) |
| ADR-03 | Detección en AudioWorklet, post-procesado (EMA, nota) en el hilo principal | El worklet hace lo pesado; el pipeline necesita el contexto de la UI (modo, cuerda) y es barato | Todo en worklet (acopla el DSP a la UI) |
| ADR-04 | Worklet compilado con esbuild a `public/worklets` | Next no empaqueta worklets; reutiliza `src/dsp` | Duplicar código en JS plano |
| ADR-05 | Aguja por rAF + escritura directa al DOM | 60 FPS sin re-renders de React | Estado React por lectura |
| ADR-06 | Zustand 5 para estado discreto + persistencia | Mínimo *boilerplate*, selectores finos, `persist` integrado | Context API (re-renders), Redux (excesivo) |
| ADR-07 | `output: "export"` + Service Worker propio | Sin servidor, offline total, control del precache | Plugins PWA de terceros (dependencia y menos control) |
| ADR-08 | `getUserMedia` sin echoCancellation/noiseSuppression/AGC | El procesado de voz altera el pitch y la dinámica | Valores por defecto del navegador |
| ADR-09 | Tablas derivadas de MIDI + temperamento calculado desde razones | Una sola fuente de verdad, recalculable con A4 | Tablas de Hz hardcodeadas |
| ADR-10 | Inyección de micrófono vía `addInitScript` en E2E | Determinista y funciona en los 3 motores | Solo flags de Chromium |
| ADR-11 | GitHub Pages + GitHub Actions para desplegar | Sin cuentas ni secretos extra; el artefacto desplegado es el mismo build probado por los E2E | Vercel/Netlify (URL en la raíz, pero requieren vincular otra cuenta) |

---

## 11. Riesgos técnicos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| ±1 ¢ en C8 con armónicos | Incumplir RNF-02 | ✅ Resuelto en el Sprint 1 con ADR-02 revisada (matriz completa en verde) |
| Micrófonos móviles con poca respuesta < 50 Hz | Lecturas inestables en B0/E1 | Garantía limitada a señal sintética (RN-06); ganancia de entrada ajustable; detección por armónicos gracias a la NSDF |
| Safari iOS: AudioContext a 48 kHz forzado / suspensión al bloquear | Lecturas cortadas | Todo parametrizado por `sampleRate`; reanudar con `visibilitychange` |
| Coste de CPU en móviles de gama baja | Saltos de hop | Benchmark en el Sprint 1 (< 5 ms); si se supera, se baja a ventana 2048 fuera del modo grave |
| Realimentación del tono de referencia | Lecturas falsas | Mute del worklet durante el tono + 100 ms (§2.3) |

---

**Próximo paso:** aprobación de esta arquitectura → Fase 3 (`docs/PLAN.md`, 4 sprints).
