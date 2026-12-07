/**
 * Puente con el núcleo en Rust (crates/qm-core compilado a WebAssembly; ver docs/RUST.md).
 *
 * - La app llama a `initCore()` una vez antes de dibujar la interfaz (src/main.tsx).
 * - Las pruebas lo cargan de forma síncrona con `initCoreSync()` (tests/unit/setup.ts).
 * - Los objetos cruzan la frontera como JSON con importes en string decimal; nunca `number`.
 *
 * El módulo `./pkg` lo genera `npm run build:wasm` y no se versiona.
 */
import init, { initSync } from './pkg/qm_core.js';

export * as core from './pkg/qm_core.js';

let ready = false;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

function markReady() {
  ready = true;
  performance.mark('qm-core-ready'); // lo lee scripts/measure-perf.mjs («calculosListos»)
  for (const l of listeners) l();
}

/** Para `useSyncExternalStore`: avisa cuando el núcleo queda listo. */
export function subscribeCore(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Carga el núcleo una sola vez (llamadas repetidas comparten la misma promesa). Si falla, la
 * próxima llamada lo reintenta. La interfaz se dibuja sin esperarlo: sólo las pantallas lo esperan.
 */
export function initCore(): Promise<void> {
  if (ready) return Promise.resolve();
  pending ??= init().then(
    () => markReady(),
    (error: unknown) => {
      pending = null;
      throw error;
    },
  );
  return pending;
}

export const isCoreReady = () => ready;

export function initCoreSync(module: BufferSource | WebAssembly.Module): void {
  if (ready) return;
  initSync({ module });
  markReady();
}

/** Llama a una función `…Json` del núcleo con una entrada serializable y devuelve su salida ya interpretada. */
export function callJson<T>(fn: (json: string) => string, input: unknown): T {
  if (!ready) throw new Error('El núcleo de cálculo (WebAssembly) no está inicializado.');
  return JSON.parse(fn(JSON.stringify(input))) as T;
}

/** Igual que `callJson` para funciones del núcleo que no usan JSON (texto en ambos sentidos). */
export function callCore<A extends unknown[], R>(fn: (...args: A) => R, ...args: A): R {
  if (!ready) throw new Error('El núcleo de cálculo (WebAssembly) no está inicializado.');
  return fn(...args);
}
