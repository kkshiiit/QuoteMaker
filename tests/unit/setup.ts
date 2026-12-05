import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';

// Núcleo de cálculo en Rust (WebAssembly): se carga una vez, de forma síncrona, para todas las pruebas.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { initCoreSync } from '../../src/wasm/core';

// Ruta desde la raíz del proyecto (en jsdom, `URL` no es la de Node y `fs` no la acepta).
initCoreSync(readFileSync(resolve(process.cwd(), 'src/wasm/pkg/qm_core_bg.wasm')));
