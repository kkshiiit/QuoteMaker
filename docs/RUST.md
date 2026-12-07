# Plan: llevar QuoteMaker a Rust

Estado: **opción A elegida (diciembre 2026)**. Los seis pasos están hechos; ver § 5. La interfaz se dibuja sin esperar al WASM y cada pantalla lo espera (§ 6).

Fecha de relevamiento: diciembre 2026, sobre la rama `releases` (PR #11).

## 1. Punto de partida

| Parte          |          Líneas TS | Qué hace                                                                   | Dependencias clave      |
| -------------- | -----------------: | -------------------------------------------------------------------------- | ----------------------- |
| `src/domain`   |              1.908 | Dinero, costeo, precios, presupuestos, ventas, stock, envíos (lógica pura) | `big.js`                |
| `src/privacy`  |                921 | Allowlists públicas, PDF, WhatsApp, recibos, redes                         | `jspdf`                 |
| `src/data`     |              1.042 | IndexedDB, repositorio, servicios, backup, demo                            | `dexie`                 |
| `src/sync`     |                482 | Motor de sincronización con Supabase                                       | `@supabase/supabase-js` |
| `src/platform` |                271 | Compartir, imágenes, almacenamiento persistente                            | Capacitor               |
| `src/ui`       | 8.025 (+3.674 CSS) | Todas las pantallas                                                        | React 19, React Router  |
| `tests`        |              3.090 | Vitest, Playwright + axe, integración PostgreSQL, live, emulador           | —                       |

Rendimiento actual medido (`docs/perf-results.json`):

- carga en escritorio: FCP de 140 ms y 162 KB transferidos;
- lista de 2.000 productos: 81 ms;
- heap: 7,8 MB.

**Hoy no hay un problema de rendimiento ni de corrección que Rust resuelva.** Lo que Rust puede aportar:

- tipos más estrictos para el dinero;
- un núcleo reutilizable (por ejemplo, para una futura app de escritorio o un servidor);
- verificación más fuerte de la frontera de privacidad.

Toolchain: `rustc 1.97.0` con el target `wasm32-unknown-unknown` y `wasm-bindgen-cli 0.2.130` (gratis).

## 2. Opciones

### A. Núcleo en Rust → WebAssembly (recomendada)

Se migran a un crate `crates/qm-core`, expuesto con `wasm-bindgen`:

- `domain/money`, `costing`, `pricing`, `quote`, `sales`, `stock`, `shipping`, `allocation` y `periods`;
- las allowlists de `privacy/public*.ts`.

Lo demás sigue en TypeScript: React, Dexie, la sincronización, jsPDF, Capacitor y el formato `Intl` de moneda.

- **Dinero:** un tipo `Dec` propio sobre enteros de precisión arbitraria (`num-bigint`) reemplaza a `big.js`. Se descartó `rust_decimal` porque guarda sólo 28 dígitos y `big.js` divide a 30 decimales: los resultados podían diferir. Los montos siguen viajando como string decimal, igual que hoy (regla 2 de `CLAUDE.md`).
- **Privacidad:**
  - `PublicQuoteDocument`, `PublicReceipt` y `PublicProduct` pasan a ser structs de Rust **sin** campos internos.
  - Un dato interno no se puede filtrar porque el tipo ni siquiera lo tiene.
  - Las pruebas anti-filtración se mantienen y se suman pruebas en Rust.
- **Costo:** 0 $. Todo es open source (`wasm-bindgen`, `num-bigint`, `proptest`).
- **Riesgos:**
  - El WASM suma peso a la carga inicial (162 KB hoy). Medido con el dinero solo: 44,6 KB con gzip.
  - Hay que inicializarlo de forma asíncrona antes del primer render.
  - Cada llamada cruza la frontera JS↔WASM con serialización. Las listas grandes se calculan en lote, no por fila.
- **Esfuerzo estimado:** 2–3 semanas de trabajo efectivo.

### B. Reescritura completa (Leptos + Tauri 2)

Interfaz en Leptos (WASM), base local en SQLite (`rusqlite`/`sqlx`), sincronización contra la API REST de Supabase con `reqwest`, PDF con `printpdf` o `typst`, y Android/escritorio con Tauri 2.

- **Qué se pierde y hay que rehacer:**
  - las 8.000 líneas de UI y las 3.674 de CSS;
  - los 193 tests unitarios y 48 e2e;
  - el PWA (Tauri no da PWA; la web quedaría como app Leptos aparte);
  - la migración de datos IndexedDB → SQLite en los teléfonos que ya usan la app.
- **Android:** cambia el pipeline de firma y de CI (Tauri usa Gradle por debajo, pero con otro proyecto). Hay que reinstalar la app al pasar de Capacitor a Tauri, porque el paquete cambia.
- **Costo:** 0 $, pero mucho tiempo.
- **Esfuerzo estimado:** 10–16 semanas, con un período en el que no se pueden sumar funciones nuevas.

### C. Quedarse en TypeScript

Sin migración. Si el objetivo es seguridad de tipos para el dinero, se puede reforzar con un tipo de marca (`type Dec = string & { __dec: true }`) y reglas de lint que prohíban `number` en montos. Esfuerzo: 2–3 días.

## 3. Orden propuesto para la opción A

Cada paso no avanza si la suite completa no pasa. Por decisión del dueño del proyecto, los commits se suman al PR abierto de `releases → main` (#11).

1. **Andamiaje**
   - Crear `crates/qm-core` y `npm run build:wasm` (`wasm-bindgen --target web`; Vite carga el `.wasm` sin plugin).
   - CI: `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test` y el build WASM.
2. **`money`**
   - Paridad exacta con `big.js`: 100.000 operaciones aleatorias (semilla fija) corridas en las dos implementaciones, comparando el texto resultante. `proptest` cubre invariantes en Rust.
   - `formatMoney` sigue en TS (`Intl`).
3. **`costing`, `allocation` y `pricing`**: se reemplazan detrás de las mismas firmas TS (un archivo `domain/*.ts` que reexporta desde WASM), así la UI no cambia.
4. **`quote`, `sales`, `stock`, `shipping` y `periods`**: igual que el paso 3. `quote.frozen` y `costHistory` no se tocan (reglas 4 y 5).
5. **Privacidad**: allowlists en Rust con sus pruebas anti-filtración. `pdf.ts`/`whatsapp.ts` siguen recibiendo sólo el documento público.
6. **Limpieza**: quitar `big.js`, medir de nuevo el rendimiento (`npm run perf`) y actualizar `ARCHITECTURE.md`.

**Criterio de éxito:** las mismas pruebas unitarias, e2e, de integración, live y de emulador pasan sin cambios en sus expectativas. La carga móvil (CPU 4×, 3G rápido) no empeora más de 10 %.

## 4. Decisión

Se eligió **A**: Rust con riesgo bajo y la app usable durante toda la migración.

## 5. Avance

| Paso                                                 | Estado                                              | Verificación                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Andamiaje                                         | Hecho                                               | `crates/qm-core`, `scripts/build-wasm.sh`, job `rust` en CI (los releases dependen de él)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2. `money`                                           | Hecho                                               | 11 pruebas en Rust (incluye `proptest`) y 100.000 operaciones idénticas a `big.js` en `tests/rust/money.parity.test.ts`. Una mutación a propósito (dividir a 29 decimales) hace fallar la prueba.                                                                                                                                                                                                                                                                                                                                                                                    |
| 3. `costing`, `allocation` y `pricing`               | Hecho (rendimiento resuelto con la opción 1 de § 6) | 20 pruebas en Rust; 193 unitarias, 48 e2e y la prueba en el emulador Android pasan sin cambiar expectativas; paridad con la versión TS anterior (`tests/rust/reference`) en 10.000 casos de precios y prorrateo y 400 negocios aleatorios; tres mutaciones a propósito la hacen fallar. Rendimiento: ver § 6.                                                                                                                                                                                                                                                                        |
| 4. `quote`, `sales`, `stock`, `shipping` y `periods` | Hecho                                               | 33 pruebas en Rust; 193 unitarias, 8 de integración y 48 e2e pasan sin cambiar expectativas; paridad con la versión TS anterior en 4.000 presupuestos, 3.000 ventas (más 600 resúmenes), 3.000 casos de stock, 5.000 envíos y 5.000 períodos (`tests/rust/domain4.parity.test.ts`); seis mutaciones a propósito (redondeo, truncado, minúsculas, años bisiestos, `trim` de JS) la hacen fallar.                                                                                                                                                                                      |
| 5. Privacidad                                        | Hecho                                               | 38 pruebas en Rust (5 con datos «canario» que no pueden aparecer en la salida); las 193 unitarias (incluye `privacy.leak.test.ts`) y las e2e de PDF y WhatsApp pasan sin cambios; 9.000 documentos (presupuestos, recibos y productos) idénticos a la versión TS anterior y sin canarios (`tests/rust/privacy.parity.test.ts`); las allowlists de Rust y TS tienen que ser iguales; seis mutaciones a propósito (incluida una filtración real) la hacen fallar.                                                                                                                      |
| 6. Limpieza                                          | Hecho                                               | big.js sale de la app: `Decimal` (`src/domain/decimal.ts`) le pide cada operación al núcleo y ESLint prohíbe importar big.js en `src`; 100.000 operaciones de `Decimal` idénticas a big.js. El núcleo lee su entrada con un lector JSON propio (`json.rs`) en lugar de `serde::Deserialize`: el `.wasm` baja de 574 KB (176 KB con gzip) a 355 KB (111 KB). 40 pruebas en Rust, 16 de paridad, 193 unitarias, 8 de integración y 50 e2e (incluida una nueva que demora el `.wasm` a propósito) pasan; una mutación del lector la detecta la paridad de privacidad. Rendimiento: § 8. |

Para correrlo localmente:

```bash
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.130 --locked
npm run test:rust   # fmt, clippy, cargo test, build WASM y paridad con big.js
```

### Qué quedó en TypeScript en el paso 4

Sólo lo que no hace cuentas con decimales:

- `quote.ts`: versión efectiva (`effectiveQuote`), transiciones de estado (`ALLOWED_TRANSITIONS`), numeración y fechas (`addDays`, `isPastValidity`). `quote.frozen` sólo se lee.
- `sales.ts`: `saleStatus`/`saleCounts` (la barra superior los usa antes de que cargue el núcleo) y la numeración. Rust tiene su propia copia de la regla, cubierta por la paridad.
- `stock.ts`: claves, etiquetas de variantes, colores y talles, `validateVariants`.
- `shipping.ts`: etiquetas, velocidades por defecto, la nota legible y el link a Google Maps.

Al núcleo sólo viajan los números y los campos que cada cálculo necesita: nunca descripciones de renglones, notas ni adjuntos. Las comparaciones de texto imitan a JavaScript (`trim` con U+FEFF, minúsculas, fechas `AAAA-MM-DD`) en `crates/qm-core/src/js.rs`.

En el inicio, también las ventas del mes y el stock bajo muestran «…» hasta que el núcleo carga; los contadores de la barra superior aparecen en ese momento.

### Cómo quedó la privacidad (paso 5)

- `buildPublicQuoteDocument`, `buildPublicReceipt` y `buildPublicProduct` le piden el documento al núcleo. Rust lo arma con structs (`PublicQuoteDocument`, `PublicReceipt`, `PublicProduct`) que **no tienen** campos internos, y lee las entradas con structs que tampoco los tienen: serde descarta costo, margen, proveedor, notas internas, costo real del envío y lo demás antes de que exista algo que filtrar.
- Antes de devolverlo, Rust revisa las claves contra su allowlist; TS vuelve a revisarlas con `assert*` (dos barreras independientes). Una prueba exige que las allowlists de Rust y de TS sean idénticas.
- Siguen en TS: normalizar los links de redes (usa `URL`), dar formato al precio de un producto (`Intl`), los nombres de archivo y los textos de WhatsApp, que sólo reciben el documento ya público. A un producto compartido sólo le pide al núcleo nombre, descripción y unidad (nunca fotos ni costo).

## 6. Rendimiento medido en el paso 3

Medido con `npm run perf` en la misma máquina, contra la versión anterior al paso 3 (`6a67e7d`). El servidor de `vite preview` comprime el JS pero no el `.wasm` (277 KB; 99 KB con gzip).

| Métrica (móvil: CPU 4×, 3G rápido) | Antes del paso 3 | Esperando el `.wasm` para dibujar | **Opción 1 (elegida)** |
| ---------------------------------- | ---------------: | --------------------------------: | ---------------------: |
| DOMContentLoaded                   |         1.282 ms |                          1.348 ms |        1.293 ms (+1 %) |
| Primera pintura (FCP)              |         1.444 ms |                          3.060 ms |        1.428 ms (−1 %) |
| Inicio visible                     |         2.350 ms |                          3.819 ms |         2.346 ms (0 %) |
| Cálculos listos (`calculosListos`) |                — |                                 — |               2.892 ms |
| Transferido hasta ver el inicio    |           184 KB |                            448 KB |                 185 KB |
| Lista de 2.000 productos           |           796 ms |                            801 ms |                 789 ms |
| 1.000 presupuestos                 |           793 ms |                            797 ms |                 787 ms |

**Opción 1, implementada:**

- La interfaz (barra superior, navegación, menú, bienvenida) se dibuja sin esperar al núcleo; el `.wasm` empieza a bajar en paralelo (`src/main.tsx`).
- Cada pantalla de `src/ui/App.tsx` se carga con `page()`, que espera su código **y** el núcleo; mientras tanto se ve «Cargando…».
- El inicio no espera: los importes que dependen del núcleo (totales de presupuestos, margen, precio sugerido de destacados) muestran «…» con `aria-busy` y se completan solos (`useCoreReady()`).
- `loadDemoData()` espera al núcleo antes de calcular.
- Si el núcleo no carga, la pantalla avisa y ofrece recargar, en lugar de quedar en blanco.
- Se descartó precargar el `.wasm` desde el HTML: competía con el JS y atrasaba la primera pintura.

El criterio de éxito (≤ 10 % en la carga móvil) **se cumple**. Achicar el `.wasm` (reemplazar `serde_json`, `wasm-opt`) queda como mejora opcional: adelantaría `calculosListos`.

## 7. Rendimiento medido en los pasos 4 y 5

Mismo método que § 6 (dos corridas de `npm run perf`; se muestra el rango). El `.wasm` creció con los tipos que cruzan la frontera como JSON: 277 KB (99 KB con gzip) en el paso 3, 451 KB (143 KB) en el paso 4 y 574 KB (176 KB) en el paso 5.

| Métrica (móvil: CPU 4×, 3G rápido) | Antes del paso 3 |   Paso 3 |                Paso 4 |         Paso 5 |
| ---------------------------------- | ---------------: | -------: | --------------------: | -------------: |
| DOMContentLoaded                   |         1.282 ms | 1.293 ms |        1.296–1.326 ms | 1.278–1.285 ms |
| Primera pintura (FCP)              |         1.444 ms | 1.428 ms | 1.484–1.520 ms (+5 %) | 1.448–1.468 ms |
| Inicio visible                     |         2.350 ms | 2.346 ms | 2.416–2.462 ms (+5 %) | 1.951–2.443 ms |
| Cálculos listos (`calculosListos`) |                — | 2.892 ms |        3.725–3.747 ms | 4.285–4.292 ms |

La carga (lo que mide el criterio de éxito, ≤ 10 %) **se sigue cumpliendo**. Lo que se atrasa es el momento en que aparecen los importes del inicio: unos 1,4 s más que en el paso 3 en un teléfono lento con 3G, y crece con cada paso porque el `.wasm` crece. Achicarlo (reemplazar `serde_json` por un formato propio, `wasm-opt`) es la primera tarea del paso 6; ya se comprobó que `opt-level = "z"` es el que menos pesa con gzip.

## 8. Rendimiento medido en el paso 6

Mismo método (dos corridas de `npm run perf`). El `.wasm` pesa 355 KB (111 KB con gzip), un 38 % menos que en el paso 5.

| Métrica (móvil: CPU 4×, 3G rápido) | Antes del paso 3 |         Paso 5 |                      Paso 6 |
| ---------------------------------- | ---------------: | -------------: | --------------------------: |
| DOMContentLoaded                   |         1.282 ms | 1.278–1.285 ms |              1.273–1.301 ms |
| Primera pintura (FCP)              |         1.444 ms | 1.448–1.468 ms |              1.464–1.468 ms |
| Inicio visible                     |         2.350 ms | 1.951–2.443 ms |              2.397–2.403 ms |
| Cálculos listos (`calculosListos`) |                — | 4.285–4.292 ms | **3.231–3.253 ms (−1,0 s)** |
| Lista de 2.000 productos           |           796 ms |              — |                  794–797 ms |
| 1.000 presupuestos                 |           793 ms |              — |                  788–794 ms |

La carga sigue dentro del criterio de éxito (≤ 10 %) y los importes del inicio aparecen un segundo antes que en el paso 5. Quedó afuera `wasm-opt` (binaryen): no está en el entorno de CI y agregarlo es opcional.
