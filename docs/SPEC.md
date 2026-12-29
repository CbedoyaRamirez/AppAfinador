# SPEC — Afinador Cromático Universal y Probador de Armónicas

| Campo | Valor |
|---|---|
| Versión | 1.0 (borrador para aprobación) |
| Fecha | 2026-12-29 |
| Fase | 1 — Requisitos y especificación funcional |
| Estado | Pendiente de aprobación del usuario |

Convención de IDs: `RN-xx` regla de negocio global · `RF-Txx` afinador · `RF-Hxx` armónica · `RF-Uxx` UI · `RNF-xx` no funcional. El PLAN y los tests deben referenciar estos IDs.

---

## 1. Glosario

| Término | Definición |
|---|---|
| **Cent (¢)** | 1/100 de semitono temperado. `cents = 1200 · log2(f / f_ref)`. |
| **A4 de referencia** | Frecuencia del La4 (MIDI 69) a partir de la cual se calculan todas las notas. |
| **Número MIDI (n)** | Índice de nota: C4 = 60, A4 = 69. C0 = 12, B8 = 119. |
| **Claridad** | Medida de confianza del detector (YIN: `1 − CMNDF(τ)`; MPM: pico de la NSDF), en el rango 0–1. |
| **Noise gate** | Umbral de nivel (dBFS RMS) por debajo del cual no se analiza la señal. |
| **EMA** | Media móvil exponencial: `y = α·x + (1 − α)·y_prev`. |
| **Hop** | Número de muestras nuevas entre dos análisis consecutivos. |
| **Blow / Draw** | Nota soplada / aspirada en una celda de armónica. |
| **Bend** | Bajada de altura controlada por el intérprete sobre la lengüeta más aguda de una celda. |
| **Slide** | Botón de la armónica cromática que sube +1 semitono todas las notas de la celda. |
| **Temperamento** | Sistema de afinación de referencia (Igual, Justa 5-limit, Justa 7-limit). |

---

## 2. Reglas de negocio globales

**RN-01 — Calibración A4.** Ajustable de **432 a 445 Hz** en pasos de 0.5 Hz. Valor por defecto **440 Hz**. Se persiste entre sesiones. Al cambiarlo se recalculan al instante todas las tablas (afinaciones, armónicas, tono de referencia).

**RN-02 — Conversión frecuencia → nota.**
```
f(n)   = A4 · 2^((n − 69) / 12)
n_real = 69 + 12 · log2(f / A4)
nota   = round(n_real)
cents  = 100 · (n_real − nota)        ∈ [−50, +50]
nombre = NOMBRES[nota mod 12] + (floor(nota / 12) − 1)
```
Nombres: `C C# D D# E F F# G G# A A# B`. La UI puede mostrar el enarmónico bemol (Db, Eb…) según el contexto: en armónicas se usa la nomenclatura de la tonalidad.

**RN-03 — Noise gate.** El umbral RMS es configurable entre **−80 y −20 dBFS** (por defecto **−50 dBFS**). Si el RMS de la ventana está por debajo del umbral, **o** si la claridad está por debajo del umbral (por defecto **0.85**, configurable de 0.5 a 0.99), no se emite lectura y la aguja vuelve a reposo con una animación de 150 ms.

**RN-04 — Suavizado EMA.** La EMA se aplica sobre los **cents** con α configurable **0.1–0.9** (por defecto **0.3**). La EMA **se reinicia** cuando cambia la nota detectada o después de un silencio (gate cerrado) de más de 200 ms, para que la aguja no "viaje" entre notas distintas.

**RN-05 — Indicador "afinado".** En guitarra y bajo, la cuerda se marca como **afinada** cuando `|cents| ≤ 2` durante al menos 300 ms seguidos.

**RN-06 — Rango de detección.**
- Rango **visualizable**: C0 (16.35 Hz) – B8 (7902.13 Hz).
- Rango con **precisión garantizada ±1 ¢**: **B0 (30.87 Hz) – C8 (4186.01 Hz)**.
- Fuera del rango garantizado la lectura es *best-effort*: muchos micrófonos de móvil atenúan fuertemente por debajo de ~50 Hz.

**RN-07 — Ventana adaptativa.** El detector usa al menos 2 periodos de la fundamental más grave esperada:
- Ventana de **2048 muestras** (@48 kHz ≈ 42.7 ms) cuando la fundamental objetivo es mayor de 80 Hz (guitarra estándar, armónica).
- Ventana de **4096 muestras** (≈ 85.3 ms) en modo bajo, guitarra de 7/8 cuerdas y modo cromático libre por debajo de 80 Hz.
- Hop fijo de **512 muestras** (≈ 10.7 ms).

**RN-08 — Rango de A4 y tablas.** Todas las frecuencias de esta SPEC están calculadas a **A4 = 440 Hz**. Como referencia, a 432 Hz B0 = 30.31 Hz y C7 = 2054.95 Hz; a 445 Hz B0 = 31.22 Hz y C7 = 2116.79 Hz.

---

## 3. Módulo 1 — Afinador de guitarras y bajos

### 3.1 Modo Cromático Libre

| ID | Requisito |
|---|---|
| RF-T01 | Detecta cualquier nota entre C0 y B8 y muestra **nombre + octava**, **frecuencia en Hz (2 decimales)** y **desviación en cents (entero con signo, −50…+50)**. |
| RF-T02 | Tiene dos visualizaciones conmutables: **aguja** (analógica, ±50 ¢) y **estrobo** (bandas cuya velocidad es proporcional a la desviación y que se detienen cuando la nota está afinada). |
| RF-T03 | Precisión de ±1 ¢ en el rango garantizado (RN-06) con señales sintéticas sinusoidales y con armónicos. |
| RF-T04 | Usa un filtro *high-pass* a 25 Hz para eliminar DC y ruido sub-sónico. No usa *low-pass* (rango completo). |

### 3.2 Modo Guiado por Instrumento y Afinación

| ID | Requisito |
|---|---|
| RF-T10 | El usuario selecciona **instrumento** (Guitarra 6, 7, 8 · Bajo 4, 5, 6) y **afinación** de las tablas de §3.3. |
| RF-T11 | **Auto-detección de cuerda**: se elige la cuerda cuya nota objetivo esté más cerca, en cents, de la frecuencia detectada. La desviación mostrada es **respecto a esa cuerda** y puede ir más allá de ±50 ¢, hasta ±1200 ¢, con la flecha "subir / bajar" indicada. |
| RF-T12 | **Selección manual de cuerda** opcional: fija la cuerda objetivo e ignora la auto-detección. |
| RF-T13 | Cada cuerda muestra su estado: sin probar / grave / aguda / afinada (RN-05). |
| RF-T14 | **Preset de filtro por instrumento**: bajo → low-pass 400 Hz + high-pass 25 Hz; guitarra → low-pass 1500 Hz + high-pass 50 Hz (o 35 Hz en 7/8 cuerdas). |

### 3.3 Tablas de afinación (A4 = 440 Hz)

Las cuerdas van de la más grave a la más aguda. Formato: `Nota (MIDI) Hz`.

#### Guitarra de 6 cuerdas

| Afinación | 6 | 5 | 4 | 3 | 2 | 1 |
|---|---|---|---|---|---|---|
| Standard | E2 (40) 82.41 | A2 (45) 110.00 | D3 (50) 146.83 | G3 (55) 196.00 | B3 (59) 246.94 | E4 (64) 329.63 |
| Drop D | D2 (38) 73.42 | A2 (45) 110.00 | D3 (50) 146.83 | G3 (55) 196.00 | B3 (59) 246.94 | E4 (64) 329.63 |
| Drop C | C2 (36) 65.41 | G2 (43) 98.00 | C3 (48) 130.81 | F3 (53) 174.61 | A3 (57) 220.00 | D4 (62) 293.66 |
| Open G | D2 (38) 73.42 | G2 (43) 98.00 | D3 (50) 146.83 | G3 (55) 196.00 | B3 (59) 246.94 | D4 (62) 293.66 |
| Open D | D2 (38) 73.42 | A2 (45) 110.00 | D3 (50) 146.83 | F#3 (54) 185.00 | A3 (57) 220.00 | D4 (62) 293.66 |
| DADGAD | D2 (38) 73.42 | A2 (45) 110.00 | D3 (50) 146.83 | G3 (55) 196.00 | A3 (57) 220.00 | D4 (62) 293.66 |
| Half-Step Down (Eb) | Eb2 (39) 77.78 | Ab2 (44) 103.83 | Db3 (49) 138.59 | Gb3 (54) 185.00 | Bb3 (58) 233.08 | Eb4 (63) 311.13 |

#### Guitarra extendida

| Afinación | 8 | 7 | 6 | 5 | 4 | 3 | 2 | 1 |
|---|---|---|---|---|---|---|---|---|
| 7 cuerdas Standard (B1) | — | B1 (35) 61.74 | E2 (40) 82.41 | A2 (45) 110.00 | D3 (50) 146.83 | G3 (55) 196.00 | B3 (59) 246.94 | E4 (64) 329.63 |
| 7 cuerdas Drop A | — | A1 (33) 55.00 | E2 (40) 82.41 | A2 (45) 110.00 | D3 (50) 146.83 | G3 (55) 196.00 | B3 (59) 246.94 | E4 (64) 329.63 |
| 8 cuerdas Standard (F#1) | F#1 (30) 46.25 | B1 (35) 61.74 | E2 (40) 82.41 | A2 (45) 110.00 | D3 (50) 146.83 | G3 (55) 196.00 | B3 (59) 246.94 | E4 (64) 329.63 |

#### Bajo eléctrico / acústico

| Afinación | 6 | 5 | 4 | 3 | 2 | 1 |
|---|---|---|---|---|---|---|
| 4 cuerdas Standard | — | — | E1 (28) 41.20 | A1 (33) 55.00 | D2 (38) 73.42 | G2 (43) 98.00 |
| 4 cuerdas Drop D | — | — | D1 (26) 36.71 | A1 (33) 55.00 | D2 (38) 73.42 | G2 (43) 98.00 |
| 5 cuerdas (B0) | — | B0 (23) 30.87 | E1 (28) 41.20 | A1 (33) 55.00 | D2 (38) 73.42 | G2 (43) 98.00 |
| 6 cuerdas (B0–C3) | B0 (23) 30.87 | E1 (28) 41.20 | A1 (33) 55.00 | D2 (38) 73.42 | G2 (43) 98.00 | C3 (48) 130.81 |

> Nota de modelado: cada afinación se guarda como una lista de números MIDI. Los Hz se derivan con RN-02 a partir del A4 activo.

### 3.4 Criterios de aceptación (afinador)

- **CA-T01** — *Dado* A4 = 440 Hz y modo cromático, *cuando* entra una senoide de 82.41 Hz a −20 dBFS, *entonces* se muestra `E2`, `82.41 Hz` y `0 ¢ ± 1`.
- **CA-T02** — *Dado* A4 = 432 Hz, *cuando* entra una senoide de 432 Hz, *entonces* se muestra `A4` y `0 ¢ ± 1`.
- **CA-T03** — *Dado* bajo de 5 cuerdas, *cuando* entra una señal de 30.87 Hz con armónicos 2–6, *entonces* la cuerda detectada es `B0` con error ≤ 1 ¢ (sin error de octava).
- **CA-T04** — *Dada* una señal de ruido blanco a −60 dBFS con el gate en −50 dBFS, *entonces* no se muestra ninguna nota y la aguja queda en reposo.
- **CA-T05** — *Dada* guitarra Standard y una senoide a 80.00 Hz, *entonces* la cuerda auto-detectada es la 6 (E2), con indicación "subir" y −51.3 ¢ ± 1.
- **CA-T06** — *Dada* una senoide estable a 0 ¢ durante 300 ms, *entonces* la cuerda pasa al estado "afinada".

---

## 4. Módulo 2 — Probador de Armónica

### 4.1 Selección de armónica

| ID | Requisito |
|---|---|
| RF-H01 | **Diatónica Richter de 10 celdas** en 12 tonalidades: G, Ab, A, Bb, B, C, Db, D, Eb, E, F, F#. |
| RF-H02 | **Cromática de 12 celdas** y **cromática de 16 celdas** en C (afinación *solo*), con estado de *slide* **fuera / dentro**. |
| RF-H03 | **Perfil de temperamento** (solo diatónica): Igual (por defecto), Justa 5-limit, Justa 7-limit (§4.4). Las cromáticas usan siempre temperamento igual. |

### 4.2 Diatónica Richter — tabla base en C (A4 = 440 Hz)

| Celda | Blow | Draw | Bends disponibles |
|---|---|---|---|
| 1 | C4 (60) 261.63 | D4 (62) 293.66 | Draw ½: Db4 277.18 |
| 2 | E4 (64) 329.63 | G4 (67) 392.00 | Draw ½: F#4 369.99 · Draw 1: F4 349.23 |
| 3 | G4 (67) 392.00 | B4 (71) 493.88 | Draw ½: Bb4 466.16 · Draw 1: A4 440.00 · Draw 1½: Ab4 415.30 |
| 4 | C5 (72) 523.25 | D5 (74) 587.33 | Draw ½: Db5 554.37 |
| 5 | E5 (76) 659.26 | F5 (77) 698.46 | — |
| 6 | G5 (79) 783.99 | A5 (81) 880.00 | Draw ½: Ab5 830.61 |
| 7 | C6 (84) 1046.50 | B5 (83) 987.77 | — |
| 8 | E6 (88) 1318.51 | D6 (86) 1174.66 | Blow ½: Eb6 1244.51 |
| 9 | G6 (91) 1567.98 | F6 (89) 1396.91 | Blow ½: F#6 1479.98 |
| 10 | C7 (96) 2093.00 | A6 (93) 1760.00 | Blow ½: B6 1975.53 · Blow 1: Bb6 1864.66 |

**RN-H01 — Regla de bends (derivable, no hardcodeada).** En cada celda, la lengüeta más aguda puede bajar hasta justo un semitono por encima de la más grave:
- Si `draw > blow` (celdas 1–6): hay `draw − blow − 1` **draw bends**: `draw − 1, draw − 2, …`.
- Si `blow > draw` (celdas 7–10): hay `blow − draw − 1` **blow bends**: `blow − 1, blow − 2, …`.

Ejemplo pedido en el requerimiento: celda 2 aspirada en C → G4 natural, F#4 (bend ½ tono), F4 (bend 1 tono). ✔

### 4.3 Transposición a las 12 tonalidades

**RN-H02.** Cada nota = nota en C + desplazamiento en semitonos (convención estándar de fabricantes: G es la armónica más grave y F# la más aguda).

| Tonalidad | G | Ab | A | Bb | B | C | Db | D | Eb | E | F | F# |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Desplazamiento | −5 | −4 | −3 | −2 | −1 | 0 | +1 | +2 | +3 | +4 | +5 | +6 |
| Celda 1 Blow | G3 196.00 | Ab3 207.65 | A3 220.00 | Bb3 233.08 | B3 246.94 | C4 261.63 | Db4 277.18 | D4 293.66 | Eb4 311.13 | E4 329.63 | F4 349.23 | F#4 369.99 |
| Celda 10 Blow | G6 1567.98 | Ab6 1661.22 | A6 1760.00 | Bb6 1864.66 | B6 1975.53 | C7 2093.00 | Db7 2217.46 | D7 2349.32 | Eb7 2489.02 | E7 2637.02 | F7 2793.83 | F#7 2959.96 |

Rango total del módulo diatónico: **G3 196.00 Hz – F#7 2959.96 Hz** (dentro del rango garantizado de RN-06). La regla de bends RN-H01 vale igual en todas las tonalidades.

### 4.4 Perfiles de temperamento (diatónica)

**RN-H03.** El objetivo de cada lengüeta es `f_objetivo = f_ET · 2^(offset/1200)`, donde el *offset* en cents se calcula a partir de razones justas con:
```
offset = 1200 · log2(razón_acumulada) − 100 · semitonos_ET
```
Anclaje: la **tónica de la tonalidad** tiene offset 0 ¢. Las notas **blow** se afinan sobre el acorde de I. Las notas **draw** se afinan sobre el acorde de V (cuya fundamental es la quinta justa 3/2 de la tónica).

| Grado (en C) | Rol | Razón acumulada | Igual | Justa 5-limit | Justa 7-limit |
|---|---|---|---|---|---|
| C (blow 1, 4, 7, 10) | I | 1/1 | 0 | 0.00 | 0.00 |
| E (blow 2, 5, 8) | 3ª de I | 5/4 | 0 | −13.69 | −13.69 |
| G (blow 3, 6, 9 · draw 2) | 5ª de I = fundamental de V | 3/2 | 0 | +1.96 | +1.96 |
| D (draw 1, 4, 8) | 5ª de V | 3/2 · 3/2 | 0 | +3.91 | +3.91 |
| B (draw 3, 7) | 3ª de V | 3/2 · 5/4 | 0 | −11.73 | −11.73 |
| F (draw 5, 9) | 7ª de V | 3/2 · 16/9 (5-l) · 3/2 · 7/4 (7-l) | 0 | −1.96 | **−29.22** |
| A (draw 6, 10) | 9ª de V | 3/2 · 9/8 | 0 | +5.87 | +5.87 |

- Los offsets son relativos a la tonalidad: en otra tonalidad se aplican al mismo grado.
- Los **bends** siempre se miden contra temperamento igual (son notas que controla el intérprete).
- Hay una advertencia en la UI: los fabricantes usan afinaciones "compromiso" propias, así que estos perfiles son de referencia.

### 4.5 Cromática (C, afinación solo, A4 = 440 Hz)

**RN-H04.** Patrón por grupo de 4 celdas: **Blow C E G C · Draw D F A B**. Con *slide* dentro, cada nota sube **+1 semitono**. Cada celda tiene 4 lengüetas (blow/draw × slide fuera/dentro).

**12 celdas (3 octavas, C4 – C#7)** — los grupos empiezan en C4, C5 y C6:

| Celda | Blow | Blow + slide | Draw | Draw + slide |
|---|---|---|---|---|
| 1 / 5 / 9 | C4 / C5 / C6 | C#4 / C#5 / C#6 | D4 / D5 / D6 | D#4 / D#5 / D#6 |
| 2 / 6 / 10 | E4 / E5 / E6 | F4 / F5 / F6 | F4 / F5 / F6 | F#4 / F#5 / F#6 |
| 3 / 7 / 11 | G4 / G5 / G6 | G#4 / G#5 / G#6 | A4 / A5 / A6 | A#4 / A#5 / A#6 |
| 4 / 8 / 12 | C5 / C6 / C7 | C#5 / C#6 / C#7 | B4 / B5 / B6 | C5 / C6 / C7 |

Extremos: C4 261.63 Hz (celda 1 blow) – C#7 2217.46 Hz (celda 12 blow + slide).

**16 celdas (4 octavas, C3 – C#7)**: añade un grupo grave **C3** (celdas 1–4: blow C3 130.81, E3 164.81, G3 196.00, C4 261.63 · draw D3 146.83, F3 174.61, A3 220.00, B3 246.94). Las celdas 5–16 equivalen a las celdas 1–12 de la de 12 celdas.

**Número de lengüetas por instrumento:** diatónica 10 celdas = **20**, cromática 12 = **48**, cromática 16 = **64**.

### 4.6 Mapa interactivo de celdas

| ID | Requisito |
|---|---|
| RF-H10 | Muestra en una cuadrícula las celdas 1–10 (o 1–12/16) con **Blow**, **Draw** y la lista de **bends disponibles** a la vez. |
| RF-H11 | Resalta en tiempo real la celda y la fila (blow/draw/bend) que coinciden con la nota detectada. Una nota que aparece en dos celdas (p. ej. G4 = blow 3 y draw 2) resalta ambas. |
| RF-H12 | En cromáticas, un conmutador de *slide* cambia la vista entre las notas con slide fuera y dentro. Con la auto-detección activada se resalta la variante detectada. |
| RF-H13 | Al tocar una celda se reproduce su nota como tono de referencia (RF-U05). |

### 4.7 Bend Tracker

| ID | Requisito |
|---|---|
| RF-H20 | Con una celda seleccionada, clasifica el pitch como **natural**, **bend ½**, **bend 1** o **bend 1½** (según los bends disponibles), asignándolo al semitono ET más cercano entre las notas posibles de esa celda. |
| RF-H21 | Muestra la desviación residual en cents respecto al objetivo del bend, con un medidor vertical que va del natural al bend más profundo. |
| RF-H22 | Un pitch a más de 50 ¢ de cualquier nota posible de la celda se marca como "fuera de celda" (overblow/overdraw no soportado). |

### 4.8 Diagnóstico de lengüetas (Reed Health Check)

| ID | Requisito |
|---|---|
| RF-H30 | Flujo guiado lengüeta por lengüeta: celda 1 blow → celda 1 draw → celda 2 blow … En cromáticas se repite con el slide dentro. El usuario puede saltar a o repetir cualquier lengüeta. |
| RF-H31 | Una lectura es **válida** cuando el pitch se mantiene estable (desviación típica < 3 ¢) durante **≥ 300 ms** con el gate abierto. Se registra la mediana de los cents de esa ventana. Tras pasar automáticamente a la siguiente lengüeta hace falta una **pausa** (al menos un frame de silencio o sin claridad) antes de medir, para que una nota que sigue sonando no se asigne a otra lengüeta con la misma altura (p. ej. celda 2 aspirada = celda 3 soplada = G4). |
| RF-H32 | Clasificación respecto a la frecuencia objetivo del perfil de temperamento activo (RN-H03):<br>• **Óptima**: `|Δ| ≤ 5 ¢` (verde)<br>• **Aceptable**: `5 ¢ < |Δ| ≤ 10 ¢` (ámbar; ajuste opcional)<br>• **Desafinada**: `|Δ| > 10 ¢` (rojo; requiere ajuste de lengüeta, indicando "limar en la punta para subir / en la base para bajar")<br>• **Obstruida / Sin respuesta**: sin lectura válida en **3 s**, o pitch fuera de ±50 ¢ del objetivo (gris) |
| RF-H33 | **Reporte final**: cuadrícula de 20/48/64 lengüetas con estado y cents, resumen (n.º por estado) y metadatos (modelo, tonalidad, A4, temperamento, fecha). |
| RF-H34 | El reporte se exporta como **PNG** (imagen del reporte) y **JSON** (datos crudos, esquema versionado). |

### 4.9 Criterios de aceptación (armónica)

- **CA-H01** — *Dada* una armónica en C, *cuando* entra una senoide de 369.99 Hz con la celda 2 seleccionada, *entonces* el bend tracker indica **Draw bend ½ (F#4)** con 0 ¢ ± 1.
- **CA-H02** — *Dada* una armónica en A, *entonces* la celda 1 blow es **A3 220.00 Hz** y la celda 10 blow **A6 1760.00 Hz**.
- **CA-H03** — *Dada* una armónica en C con perfil Justa 7-limit, *cuando* entra en la celda 5 draw una senoide de `698.46 · 2^(−29.22/1200)` Hz, *entonces* el estado es **Óptima** (0 ¢ ± 1).
- **CA-H04** — *Dada* la misma señal con perfil Igual, *entonces* el estado es **Desafinada** (−29 ¢).
- **CA-H05** — *Dada* una lengüeta sin señal durante 3 s, *entonces* queda como **Obstruida / Sin respuesta** y el flujo avanza.
- **CA-H06** — *Dada* una diatónica completada, *entonces* el reporte contiene exactamente **20** lengüetas. En la cromática de 16 celdas, **64**.

---

## 5. Módulo 3 — Interfaz de usuario (UI/UX)

| ID | Requisito |
|---|---|
| RF-U01 | **Alto contraste**: tema oscuro por defecto, contraste mínimo **7:1 (WCAG AAA)** en lecturas principales (nota, cents, estado). Hay un tema claro opcional. El estado no se comunica solo con color: siempre va acompañado de icono o texto. |
| RF-U02 | **Responsivo** desde 360 px de ancho (móvil vertical) hasta escritorio. Vista principal usable con una mano. |
| RF-U03 | **Modo escenario / atril**: tipografía de nota ≥ 96 px, controles ≥ 48 px, pantalla siempre encendida (Wake Lock API cuando esté disponible). |
| RF-U04 | **Visualización opcional** de forma de onda y espectro (FFT) en tiempo real; desactivada por defecto para ahorrar batería. |
| RF-U05 | **Tono de referencia**: generador de onda **sinusoidal o triangular** con cualquier nota de C2 a C7, volumen ajustable y fade-in/out de 20 ms (sin clics). Respeta el A4 activo. Se silencia la detección mientras suena, para evitar realimentación. |
| RF-U06 | **Permisos de micrófono**: pantalla explicativa antes de pedir permiso, y estados claros para *denegado*, *no disponible* y *en uso por otra app*, con instrucciones de recuperación. |
| RF-U07 | **Ajustes**: A4, noise gate, umbral de claridad, α de EMA, aguja/estrobo, tema y temperamento. Todo se persiste localmente. |
| RF-U08 | Navegación principal: **Afinador** · **Armónica** · **Ajustes**. |

---

## 6. Requisitos no funcionales

| ID | Requisito |
|---|---|
| RNF-01 | **Latencia `< 50 ms`**, medida desde que se completa un hop de audio (512 muestras) hasta que el resultado se pinta en la UI: hop ≈ 10.7 ms + cómputo < 5 ms + entrega/render ≤ 16.7 ms. **Excepción física documentada**: la primera lectura de una nota nueva necesita llenar la ventana de análisis (RN-07). Para fundamentales bajo 80 Hz eso son ~85 ms, porque YIN/MPM necesitan al menos 2 periodos (B0 = 32.4 ms por periodo). |
| RNF-02 | **Precisión ±1 ¢** en el rango B0–C8 con señales sintéticas (senoide pura y senoide con armónicos 2–6 de amplitud decreciente), a 44.1 kHz y 48 kHz. |
| RNF-03 | **Robustez de octava**: 0 errores de octava en la batería de tests con armónicos de amplitud mayor que la fundamental (fundamental débil, típica de bajos y cuerdas graves). |
| RNF-04 | **60 FPS** en la aguja y el estrobo. El hilo principal no hace DSP. |
| RNF-05 | **PWA offline**: instalable y 100 % funcional sin conexión después de la primera visita. |
| RNF-06 | **Privacidad**: el audio nunca sale del dispositivo. No hay grabación, subida ni analítica de audio. |
| RNF-07 | **Compatibilidad**: Chrome/Edge (últimas 2), Safari iOS/macOS 16+, Firefox (últimas 2). Requiere contexto seguro (HTTPS) para `getUserMedia` y `AudioWorklet`. |
| RNF-08 | **Calidad**: `npm run typecheck`, `npm run lint` y `npm run test` en verde antes de cualquier commit o cambio de fase. Los E2E Playwright en verde antes de una release. |
| RNF-09 | **CI/CD**: cada *push* y *pull request* ejecuta en GitHub Actions typecheck, lint, tests unitarios con cobertura (≥ 95 % en `src/dsp` y `src/instruments`) y E2E en Chromium, Firefox y WebKit. El despliegue a **GitHub Pages** (https://cbedoyaramirez.github.io/AppAfinador/) solo ocurre desde `master` con todo en verde, y publica **exactamente el build que probaron los E2E**. |

---

## 7. Fuera de alcance (versión 1)

- Overblows / overdraws en diatónica.
- Cromáticas en tonalidades distintas de C y afinaciones especiales (Country, Paddy Richter, Natural Minor…), que quedan para una versión futura.
- Afinaciones "compromiso" específicas de cada fabricante (se cubren de forma aproximada con los perfiles de §4.4).
- Otros instrumentos (violín, ukelele, banjo) y afinaciones personalizadas por el usuario. El modelo de datos (lista de MIDI) debe permitir añadirlos después sin rediseño.
- Grabación o almacenamiento de audio.

---

## 8. Trazabilidad

| Área | IDs | Verificación prevista |
|---|---|---|
| Matemática de notas | RN-01, RN-02, RN-08 | Vitest `tests/dsp` |
| Detector y filtros | RN-03, RN-04, RN-06, RN-07, RF-T03, RNF-01…03 | Vitest con señales sintéticas + benchmark |
| Tablas de afinación | RF-T10…T14, §3.3 | Vitest `tests/instruments` contra estas tablas |
| Armónica | RN-H01…H04, RF-H01…H34 | Vitest `tests/instruments` + E2E |
| UI / PWA | RF-U01…U08, RNF-04…07 | Playwright con micrófono simulado (`--use-fake-device-for-media-stream` + WAV sintético) |

---

**Próximo paso:** aprobación de esta SPEC → Fase 2 (`docs/ARCHITECTURE.md`).
