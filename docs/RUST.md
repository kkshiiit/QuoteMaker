# Plan: llevar QuoteMaker a Rust

Estado: **propuesta, sin código**. Este documento sirve para decidir. No cambia nada de la app.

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

Toolchain disponible: `rustc 1.97.0`. Sólo está instalado el target nativo; falta `wasm32-unknown-unknown`, que es gratis (`rustup target add`).

## 2. Opciones

### A. Núcleo en Rust → WebAssembly (recomendada)

Se migran a un crate `crates/qm-core`, expuesto con `wasm-bindgen`:

- `domain/money`, `costing`, `pricing`, `quote`, `sales`, `stock`, `shipping`, `allocation` y `periods`;
- las allowlists de `privacy/public*.ts`.

Lo demás sigue en TypeScript: React, Dexie, la sincronización, jsPDF, Capacitor y el formato `Intl` de moneda.

- **Dinero:** `rust_decimal` reemplaza a `big.js`. `RoundingStrategy::MidpointAwayFromZero` equivale a `Big.roundHalfUp`. Los montos siguen viajando como string decimal, igual que hoy (regla 2 de `CLAUDE.md`).
- **Privacidad:**
  - `PublicQuoteDocument`, `PublicReceipt` y `PublicProduct` pasan a ser structs de Rust **sin** campos internos.
  - Un dato interno no se puede filtrar porque el tipo ni siquiera lo tiene.
  - Las pruebas anti-filtración se mantienen y se suman pruebas en Rust.
- **Costo:** 0 $. Todo es open source (`wasm-bindgen`, `wasm-pack`, `rust_decimal`, `serde`).
- **Riesgos:**
  - El WASM suma unos 60–120 KB comprimidos a la carga inicial, contra los 162 KB de hoy.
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

Cada paso es un PR `releases → main` separado y no avanza si la suite completa no pasa.

1. **Andamiaje**
   - Crear el workspace `crates/qm-core`, `wasm-pack build --target web` y el plugin de Vite para WASM.
   - CI: `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test` y el build WASM.
2. **`money`**
   - Paridad exacta con `big.js` mediante una prueba de propiedades (`proptest`): 100.000 operaciones aleatorias comparadas contra la implementación TS.
   - `formatMoney` sigue en TS (`Intl`).
3. **`costing`, `allocation` y `pricing`**: se reemplazan detrás de las mismas firmas TS (un archivo `domain/*.ts` que reexporta desde WASM), así la UI no cambia.
4. **`quote`, `sales`, `stock`, `shipping` y `periods`**: igual que el paso 3. `quote.frozen` y `costHistory` no se tocan (reglas 4 y 5).
5. **Privacidad**: allowlists en Rust con sus pruebas anti-filtración. `pdf.ts`/`whatsapp.ts` siguen recibiendo sólo el documento público.
6. **Limpieza**: quitar `big.js`, medir de nuevo el rendimiento (`npm run perf`) y actualizar `ARCHITECTURE.md`.

**Criterio de éxito:** las mismas pruebas unitarias, e2e, de integración, live y de emulador pasan sin cambios en sus expectativas. La carga móvil (CPU 4×, 3G rápido) no empeora más de 10 %.

## 4. Decisión pendiente

Hay que elegir A, B o C. Recomendación: **A** si se quiere Rust con riesgo bajo y la app usable durante toda la migración. **C** si el objetivo es sólo blindar el manejo de dinero.
