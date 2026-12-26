/**
 * Inicio como el diseño de referencia: buscador con botón de escanear, mosaicos de categorías
 * con ícono y «Productos destacados» en 3 columnas (corazón, puntos de color y precio).
 * El catálogo completo, con stock, filtros y botones para armar pedidos, está en Productos.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../data/db';
import { suggestedPrice } from '../../data/services';
import { putRecord } from '../../data/repo';
import type { Product } from '../../domain/types';
import { matches } from '../search';
import { useCoreReady, useMoney, useSettings } from '../hooks';
import { categoryIcon, CategoryTiles } from './CategoryTiles';
import { ColorDots } from './Catalog';
import { Icon } from './Icon';
import { Dialog } from './ui';

const FEATURED = 6;

function Heart({ product }: { product: Product }) {
  const on = !!product.favorite;
  return (
    <button type="button" className={`home-heart ${on ? 'on' : ''}`} aria-pressed={on} aria-label={`Favorito: ${product.name}`} onClick={() => void putRecord('products', { ...product, favorite: !on })}>
      <Icon name="heart" />
    </button>
  );
}

interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<Array<{ rawValue: string }>>;
}
type BarcodeCtor = new (opts?: { formats?: string[] }) => BarcodeDetectorLike;

/** Lector de códigos con la cámara (si el navegador lo permite). El código va al buscador. */
function ScanDialog({ open, onClose, onCode }: { open: boolean; onClose: () => void; onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'idle' | 'on' | 'unsupported' | 'denied'>('idle');
  useEffect(() => {
    if (!open) return;
    const Ctor = (window as unknown as { BarcodeDetector?: BarcodeCtor }).BarcodeDetector;
    if (!Ctor || !navigator.mediaDevices?.getUserMedia) {
      setState('unsupported');
      return;
    }
    let stream: MediaStream | null = null;
    let raf = 0;
    let stop = false;
    const detector = new Ctor();
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (stop) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current;
        if (!v) return;
        v.srcObject = stream;
        await v.play();
        setState('on');
        const tick = async () => {
          if (stop) return;
          try {
            const found = await detector.detect(v);
            const code = found[0]?.rawValue?.trim();
            if (code) return onCode(code);
          } catch {
            /* cuadro sin código: se sigue mirando */
          }
          raf = requestAnimationFrame(() => void tick());
        };
        void tick();
      } catch {
        setState('denied');
      }
    })();
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      setState('idle');
    };
  }, [open, onCode]);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Escanear código"
      className="sheet"
      actions={
        <button type="button" className="btn" onClick={onClose}>
          Cancelar
        </button>
      }
    >
      {state === 'unsupported' ? (
        <p>Este dispositivo no puede leer códigos con la cámara. Escribí el código en el buscador: también busca por código.</p>
      ) : state === 'denied' ? (
        <p>No se pudo abrir la cámara. Revisá el permiso de cámara de la app o escribí el código en el buscador.</p>
      ) : (
        <>
          <video ref={video} className="scan-video" muted playsInline aria-label="Vista de la cámara" />
          <p className="small muted">Apuntá al código de barras o QR del producto.</p>
        </>
      )}
    </Dialog>
  );
}

export function HomeCatalog({ empty }: { empty: ReactNode }) {
  const settings = useSettings();
  const money = useMoney();
  const coreReady = useCoreReady();
  const [q, setQ] = useState('');
  const query = useDeferredValue(q);
  const [cat, setCat] = useState('');
  const [scan, setScan] = useState(false);
  const onCode = useCallback((code: string) => {
    setScan(false);
    setCat('');
    setQ(code);
  }, []);
  const products = useLiveQuery(() => db.products.toArray(), []);
  const categories = useLiveQuery(() => db.categories.toArray(), []);
  const catName = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c.name])), [categories]);
  const activeCats = useMemo(() => (categories ?? []).filter((c) => !c.archived).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name, 'es')), [categories]);

  const list = useMemo(() => {
    if (!products) return [];
    return products
      .filter((p) => !p.archived && p.active)
      .filter((p) => !cat || p.categoryId === cat)
      .filter((p) => matches(`${p.name} ${p.sku} ${p.description} ${p.categoryId ? (catName.get(p.categoryId) ?? '') : ''} ${(p.variants ?? []).map((v) => `${v.color} ${v.size}`).join(' ')}`, query))
      .sort((a, b) => (!!a.favorite !== !!b.favorite ? (a.favorite ? -1 : 1) : b.updatedAt.localeCompare(a.updatedAt)));
  }, [products, cat, query, catName]);

  if (products === undefined) {
    return (
      <p className="small muted" role="status">
        Cargando…
      </p>
    );
  }
  if (products.length === 0) return <>{empty}</>;

  const searching = !!query.trim() || !!cat;
  const shown = list.slice(0, searching ? 12 : FEATURED);
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (cat) params.set('categoria', cat);
  const allLink = `/productos${params.toString() ? `?${params.toString()}` : ''}`;

  return (
    <section className="home-catalog" aria-label="Catálogo">
      <div className="home-search" role="search">
        <span className="home-search-box">
          <Icon name="search" />
          <label htmlFor="home-q" className="sr-only">
            Buscar productos
          </label>
          <input id="home-q" type="search" placeholder="Buscar productos, código o categoría…" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
        </span>
        <button type="button" className="home-scan" aria-label="Escanear código" aria-haspopup="dialog" onClick={() => setScan(true)}>
          <Icon name="scan" />
        </button>
      </div>

      <CategoryTiles categories={activeCats} value={cat} onChange={setCat} all={false} />

      <div className="home-head">
        <h2 id="home-feat">{searching ? `${list.length} resultado${list.length === 1 ? '' : 's'}` : 'Productos destacados'}</h2>
        <Link to={allLink} className="home-all">
          Ver todo
          <Icon name="arrowRight" />
        </Link>
      </div>

      {shown.length === 0 ? (
        <p className="muted home-none">
          No hay productos que coincidan.{' '}
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setQ('');
              setCat('');
            }}
          >
            Ver todos
          </button>
        </p>
      ) : (
        <ul className="home-grid" aria-labelledby="home-feat">
          {shown.map((p) => {
            const price = coreReady ? (p.manualPrice ?? suggestedPrice(p, settings)) : null;
            return (
              <li key={p.id} className="home-card">
                <Link to={`/productos/${p.id}`} className="home-link">
                  <span className="home-img">
                    {p.image ? (
                      <img src={p.image} alt="" loading="lazy" decoding="async" />
                    ) : (
                      <span className="home-ph" aria-hidden="true">
                        <Icon name={categoryIcon(p.categoryId ? (catName.get(p.categoryId) ?? p.name) : p.name)} />
                      </span>
                    )}
                  </span>
                  <span className="home-body">
                    <span className="home-name">{p.name}</span>
                    <ColorDots product={p} size={11} max={4} />
                    <span className="home-price num">{!coreReady ? <span aria-busy="true">…</span> : price ? money(price) : <span className="muted">Sin precio</span>}</span>
                  </span>
                </Link>
                <Heart product={p} />
              </li>
            );
          })}
        </ul>
      )}
      <ScanDialog
        open={scan}
        onClose={() => setScan(false)}
        onCode={onCode}
      />
    </section>
  );
}
