import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './ui/styles.css';
import { initCore } from './wasm/core';

const root = document.getElementById('root')!;

// El núcleo de cálculo (Rust → WebAssembly) tiene que estar listo antes de dibujar cualquier importe.
initCore().then(
  () => {
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  },
  (error: unknown) => {
    console.error(error);
    root.innerHTML =
      '<p role="alert" style="padding:24px;font:16px system-ui">No se pudo cargar el motor de cálculo. Recargá la página; si sigue pasando, actualizá el navegador.</p>';
  },
);

// Service worker (PWA): sólo en web de producción. La actualización la confirma la persona.
if (import.meta.env.PROD && !('Capacitor' in window && (window as unknown as { Capacitor: { isNativePlatform(): boolean } }).Capacitor.isNativePlatform())) {
  void import('virtual:pwa-register').then(({ registerSW }) => {
    const update = registerSW({
      onNeedRefresh() {
        window.dispatchEvent(new CustomEvent('qm-update-available', { detail: () => update(true) }));
      },
    });
  });
}
