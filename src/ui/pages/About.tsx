import { useState } from 'react';
import { APP_NAME, LogoMark } from '../components/Icon';
import { PRIVACY_URL } from '../links';
import { PageHeader } from '../components/ui';

/** Las licencias completas viajan en la app (public/licencias.txt) y se leen solo si alguien las abre. */
function Licencias() {
  const [texto, setTexto] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const cargar = async () => {
    setError(false);
    try {
      const r = await fetch('./licencias.txt');
      if (!r.ok) throw new Error(String(r.status));
      setTexto(await r.text());
    } catch {
      setError(true);
    }
  };
  if (texto === null)
    return (
      <div>
        <button className="btn" type="button" onClick={cargar}>
          Leer todas las licencias
        </button>
        {error && (
          <p className="warn-text small" role="status" style={{ marginTop: 8 }}>
            No se pudieron abrir. Probá de nuevo con conexión.
          </p>
        )}
      </div>
    );
  return (
    <pre className="small" tabIndex={0} role="region" aria-label="Licencias de terceros" style={{ maxHeight: '60vh', overflow: 'auto', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
      {texto}
    </pre>
  );
}

export default function About() {
  return (
    <>
      <PageHeader title="Información" />
      <section className="card stack">
        <div className="row">
          <LogoMark size={56} title={`Logo de ${APP_NAME}`} />
          <div>
            <h2>{APP_NAME}</h2>
            <p className="muted">Versión {__APP_VERSION__}</p>
          </div>
        </div>
        <p>Herramienta privada para tu negocio: costos reales, precios con margen sano, ventas en el local y online, productos para compartir en redes y presupuestos profesionales.</p>
        <h3>Privacidad</h3>
        <ul>
          <li>Tus datos se guardan en este dispositivo (IndexedDB). No hay publicidad ni analíticas.</li>
          <li>Los PDF y mensajes para clientes se generan desde una lista cerrada de campos comerciales: costos, márgenes, proveedores y notas privadas nunca se incluyen.</li>
          <li>La nube es privada y opcional: sin iniciar sesión, nada sale de este dispositivo. Con una cuenta, la copia se guarda en Supabase, en Estados Unidos.</li>
          <li>{APP_NAME} nunca publica, envía mensajes ni cambia estados por su cuenta: vos elegís qué compartir y dónde.</li>
          <li>Al compartir un producto sólo salen nombre, descripción, precio, fotos/videos y links a tus redes. Los videos quedan sólo en este dispositivo.</li>
        </ul>
        <p>
          <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">
            Política de privacidad completa
          </a>
        </p>
        <h3>Licencia</h3>
        <p>Código abierto bajo licencia MIT. Bibliotecas de terceros: React, React Router, Dexie, jsPDF, Supabase JS, Capacitor; en el núcleo Rust: num-bigint, serde, serde_json y wasm-bindgen (MIT / Apache-2.0). Letras Inter y Cormorant Garamond (OFL).</p>
        <Licencias />
      </section>
    </>
  );
}
