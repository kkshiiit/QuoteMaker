/**
 * Catálogo de productos (Inicio y Productos): buscador, categorías deslizables, Filtrar y Ordenar
 * en una hoja desde abajo, grilla o lista, puntos de color y cantidad disponible.
 * Modelo: Treinta (inventario con stock en rojo cuando queda poco), Kyte y Mercado Libre (grilla de 2,
 * chips de filtros, muestras de color con «+N»).
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { db } from '../../data/db';
import { suggestedPrice } from '../../data/services';
import { D } from '../../domain/money';
import { productStock } from '../../domain/stock';
import type { Product } from '../../domain/types';
import { putRecord } from '../../data/repo';
import { matches } from '../search';
import { useCoreReady, useMoney, usePrefs, useSettings, useStockBalances } from '../hooks';
import { categoryIcon } from './CategoryTiles';
import { Icon } from './Icon';
import { Swatch } from './StockPanel';
import { AddToOrder, CartBar } from './OrderControls';
import { Dialog, EmptyState } from './ui';

export type CatalogFilter = 'activos' | 'favoritos' | 'stock-bajo' | 'sin-stock' | 'todos' | 'inactivos' | 'archivados' | 'sin-costo' | 'desactualizados';
export type CatalogSort = 'nombre' | 'precio-menor' | 'precio' | 'costo' | 'stock' | 'actualizado';

const FILTERS: Array<{ value: CatalogFilter; label: string }> = [
  { value: 'activos', label: 'Activos' },
  { value: 'favoritos', label: 'Favoritos' },
  { value: 'stock-bajo', label: 'Poco stock' },
  { value: 'sin-stock', label: 'Sin stock' },
  { value: 'todos', label: 'Todos' },
  { value: 'inactivos', label: 'Inactivos' },
  { value: 'sin-costo', label: 'Sin costo' },
  { value: 'desactualizados', label: 'Costo viejo' },
  { value: 'archivados', label: 'Archivados' },
];
const SORTS: Array<{ value: CatalogSort; label: string }> = [
  { value: 'nombre', label: 'Nombre (A a Z)' },
  { value: 'precio-menor', label: 'Menor precio' },
  { value: 'precio', label: 'Mayor precio' },
  { value: 'stock', label: 'Menos stock primero' },
  { value: 'costo', label: 'Mayor costo' },
  { value: 'actualizado', label: 'Últimos editados' },
];
const PAGE = 50;

function FavoriteButton({ product }: { product: Product }) {
  const on = !!product.favorite;
  return (
    <button type="button" className={`fav-btn ${on ? 'on' : ''}`} aria-pressed={on} aria-label={`Favorito: ${product.name}`} onClick={() => void putRecord('products', { ...product, favorite: !on })}>
      <Icon name="heart" />
    </button>
  );
}

/** Colores distintos de las variantes (sin repetir), para los puntos de la tarjeta. */
export function productColors(p: Product): Array<{ id: string; hex: string; name: string }> {
  const seen = new Set<string>();
  const out: Array<{ id: string; hex: string; name: string }> = [];
  for (const v of p.variants ?? []) {
    if (!v.colorHex || seen.has(v.colorHex.toLowerCase())) continue;
    seen.add(v.colorHex.toLowerCase());
    out.push({ id: v.id, hex: v.colorHex, name: v.color });
  }
  return out;
}

export function ColorDots({ product, max = 4, size = 14 }: { product: Product; max?: number; size?: number }) {
  const colors = productColors(product);
  if (!colors.length) return null;
  const names = colors.map((c) => c.name).filter(Boolean);
  return (
    <span className="color-dots" role="img" aria-label={`${colors.length} ${colors.length === 1 ? 'color' : 'colores'}${names.length ? `: ${names.join(', ')}` : ''}`}>
      {colors.slice(0, max).map((c) => (
        <Swatch key={c.id} hex={c.hex} size={size} />
      ))}
      {colors.length > max && <span className="color-more">+{colors.length - max}</span>}
    </span>
  );
}

/** «9 disponibles» (en naranja si queda poco de algo) o «Sin stock», como en Treinta. */
export function StockText({ total, low, unit }: { total: string; low: boolean; unit?: string }) {
  const n = D(total);
  if (n.lte(0)) return <span className="stock-text out">Sin stock</span>;
  const u = unit && unit !== 'u' && unit !== 'unidad' ? ` ${unit}` : '';
  return (
    <span className={`stock-text ${low ? 'low' : ''}`}>
      {low && <Icon name="alert" />}
      {n.toString()}
      {u} {n.eq(1) && !u ? 'disponible' : 'disponibles'}
      {low && <span className="sr-only"> (poco stock)</span>}
    </span>
  );
}

/** Grupo de opciones como pastillas (una sola elegida). */
function ChipChoice<T extends string>({ legend, value, options, onChange }: { legend: string; value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void }) {
  return (
    <fieldset className="chip-choice">
      <legend>{legend}</legend>
      <div className="chips-wrap">
        {options.map((o) => (
          <button key={o.value} type="button" className="chip" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
            {value === o.value && <Icon name="check" />}
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Catalog({ preview, empty }: { preview?: number; empty?: ReactNode }) {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const query = useDeferredValue(q);
  const filter = (params.get('filtro') as CatalogFilter) || 'activos';
  const sort = (params.get('orden') as CatalogSort) || 'nombre';
  const cat = params.get('categoria') || '';
  const view = params.get('vista') === 'lista' ? 'lista' : 'grilla';
  const [limit, setLimit] = useState(preview ?? PAGE);
  const [sheet, setSheet] = useState<null | 'filtrar' | 'ordenar'>(null);
  const settings = useSettings();
  const money = useMoney();
  const [prefs] = usePrefs();
  const coreReady = useCoreReady();
  const products = useLiveQuery(() => db.products.toArray(), []);
  const categories = useLiveQuery(() => db.categories.toArray(), []);
  const activeCats = useMemo(() => (categories ?? []).filter((c) => !c.archived).sort((a, b) => a.name.localeCompare(b.name, 'es')), [categories]);
  const catName = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c.name])), [categories]);
  const balances = useStockBalances();

  // El buscador vive en la dirección (?q=), así «Buscar» desde otra pantalla llega acá.
  useEffect(() => {
    const t = setTimeout(() => {
      const cur = params.get('q') ?? '';
      if (cur === q.trim()) return;
      const n = new URLSearchParams(params);
      if (q.trim()) n.set('q', q.trim());
      else n.delete('q');
      setParams(n, { replace: true });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const list = useMemo(() => {
    if (!products) return [];
    const staleLimit = new Date(Date.now() - settings.costStaleDays * 86400000).toISOString();
    const b = balances ?? new Map<string, string>();
    const rows = products
      .map((p) => ({
        p,
        price: coreReady ? (p.manualPrice ?? suggestedPrice(p, settings)) : null,
        stock: coreReady && p.trackStock ? productStock(p, b) : null,
      }))
      .filter(({ p, stock }) => {
        if (filter === 'activos') return !p.archived && p.active;
        if (filter === 'favoritos') return !p.archived && !!p.favorite;
        if (filter === 'stock-bajo') return !p.archived && !!stock && stock.low && D(stock.total).gt(0);
        if (filter === 'sin-stock') return !p.archived && !!stock && D(stock.total).lte(0);
        if (filter === 'inactivos') return !p.archived && !p.active;
        if (filter === 'archivados') return p.archived;
        if (filter === 'sin-costo') return !p.archived && !p.currentCost;
        if (filter === 'desactualizados') return !p.archived && !!p.costUpdatedAt && p.costUpdatedAt < staleLimit;
        return !p.archived;
      })
      .filter(({ p }) => !cat || p.categoryId === cat)
      .filter(({ p }) => matches(`${p.name} ${p.sku} ${p.description} ${(p.variants ?? []).map((v) => `${v.color} ${v.size}`).join(' ')}`, query));
    const cmpDec = (a: string | null, b: string | null, asc = false) => (a === null ? 1 : b === null ? -1 : asc ? D(a).cmp(D(b)) : D(b).cmp(D(a)));
    rows.sort((a, b) => {
      if (sort === 'nombre' && !!a.p.favorite !== !!b.p.favorite) return a.p.favorite ? -1 : 1;
      if (sort === 'costo') return cmpDec(a.p.currentCost, b.p.currentCost);
      if (sort === 'precio') return cmpDec(a.price, b.price);
      if (sort === 'precio-menor') return cmpDec(a.price, b.price, true);
      if (sort === 'stock') return cmpDec(a.stock?.total ?? null, b.stock?.total ?? null, true);
      if (sort === 'actualizado') return b.p.updatedAt.localeCompare(a.p.updatedAt);
      return a.p.name.localeCompare(b.p.name, 'es');
    });
    return rows;
  }, [products, filter, sort, cat, query, settings, balances, coreReady]);

  const set = (k: string, v: string) => {
    const n = new URLSearchParams(params);
    if (v) n.set(k, v);
    else n.delete(k);
    setParams(n, { replace: true });
    setLimit(preview ?? PAGE);
  };

  if (products === undefined) {
    return (
      <p className="small muted" role="status">
        Cargando…
      </p>
    );
  }
  if (products.length === 0) return <>{empty}</>;

  const filterLabel = FILTERS.find((f) => f.value === filter)?.label ?? '';
  const sortLabel = SORTS.find((s) => s.value === sort)?.label ?? '';
  const shown = list.slice(0, limit);
  const allLink = `/productos${params.toString() ? `?${params.toString()}` : ''}`;

  return (
    <section className="catalog" aria-label="Catálogo de productos">
      <div className="catalog-search" role="search">
        <label htmlFor="catalog-q" className="sr-only">
          Buscar productos
        </label>
        <input id="catalog-q" className="input" type="search" placeholder="Buscar por nombre, código o color…" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
      </div>

      {activeCats.length > 0 && (
        <div className="cat-chips" role="group" aria-label="Categorías">
          <button type="button" className="chip" aria-pressed={!cat} onClick={() => set('categoria', '')}>
            <Icon name="grid" />
            Todas
          </button>
          {activeCats.map((c) => (
            <button key={c.id} type="button" className="chip" aria-pressed={cat === c.id} onClick={() => set('categoria', cat === c.id ? '' : c.id)}>
              <Icon name={categoryIcon(c.name)} />
              {c.name}
            </button>
          ))}
        </div>
      )}

      <div className="catalog-bar">
        <p className="small muted catalog-count" aria-live="polite">
          {list.length} producto{list.length === 1 ? '' : 's'}
        </p>
        <div className="catalog-tools">
          <button type="button" className={`chip ${filter !== 'activos' ? 'chip-on' : ''}`} onClick={() => setSheet('filtrar')} aria-haspopup="dialog">
            <Icon name="settings" />
            {filter !== 'activos' ? filterLabel : 'Filtrar'}
          </button>
          <button type="button" className={`chip ${sort !== 'nombre' ? 'chip-on' : ''}`} onClick={() => setSheet('ordenar')} aria-haspopup="dialog">
            <Icon name="stack" />
            {sort !== 'nombre' ? sortLabel : 'Ordenar'}
          </button>
          <div className="seg-mini" role="group" aria-label="Vista">
            <button type="button" className="btn btn-sm btn-icon" aria-pressed={view === 'grilla'} aria-label="Ver en cuadrícula" onClick={() => set('vista', '')}>
              <Icon name="grid" />
            </button>
            <button type="button" className="btn btn-sm btn-icon" aria-pressed={view === 'lista'} aria-label="Ver en lista" onClick={() => set('vista', 'lista')}>
              <Icon name="menu" />
            </button>
          </div>
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon="search"
          title="Sin resultados"
          text="Probá con otra palabra o cambiá los filtros."
          action={
            <button
              type="button"
              className="btn"
              onClick={() => {
                setQ('');
                setParams(new URLSearchParams(), { replace: true });
              }}
            >
              Limpiar búsqueda y filtros
            </button>
          }
        />
      ) : view === 'grilla' ? (
        <ul className="catalog-grid" aria-label="Catálogo">
          {shown.map(({ p, price, stock }) => (
            <li key={p.id} className="catalog-card">
              <Link to={`/productos/${p.id}`} className="catalog-link">
                <span className="catalog-img">
                  {p.image ? <img src={p.image} alt="" loading="lazy" decoding="async" /> : <span aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span>}
                  {stock && D(stock.total).lte(0) && <span className="catalog-flag">Sin stock</span>}
                </span>
                <span className="catalog-body">
                  <span className="title">{p.name}</span>
                  <span className="num catalog-price">{!coreReady ? <span aria-busy="true">…</span> : price ? money(price) : <span className="muted">Sin precio</span>}</span>
                  <span className="catalog-meta">
                    <ColorDots product={p} />
                    {stock && <StockText total={stock.total} low={stock.low} unit={p.unit} />}
                  </span>
                </span>
              </Link>
              <FavoriteButton product={p} />
              {coreReady && p.active && !p.archived && <AddToOrder product={p} stock={stock} />}
            </li>
          ))}
        </ul>
      ) : (
        <ul className="list catalog-list" aria-label="Lista de productos">
          {shown.map(({ p, price, stock }) => (
            <li key={p.id} className="catalog-row">
              <Link className="list-item" to={`/productos/${p.id}`}>
                {p.image ? (
                  <img className="thumb" src={p.image} alt="" loading="lazy" decoding="async" width={48} height={48} />
                ) : (
                  <span className="thumb" aria-hidden="true">
                    {p.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="grow">
                  <div className="title">
                    {p.favorite && <span className="sr-only">Favorito: </span>}
                    {p.name}
                  </div>
                  <div className="sub">
                    {[p.sku, p.categoryId ? catName.get(p.categoryId) : null, !p.active ? 'Inactivo' : null, p.archived ? 'Archivado' : null].filter(Boolean).join(' · ')}
                  </div>
                  <div className="catalog-meta">
                    <ColorDots product={p} size={12} max={6} />
                    {stock && <StockText total={stock.total} low={stock.low} unit={p.unit} />}
                  </div>
                </div>
                <div className="end">
                  <div className="num" style={{ fontWeight: 650 }}>
                    {!coreReady ? <span aria-busy="true">…</span> : price ? money(price) : <span className="badge badge-warn">Sin precio</span>}
                  </div>
                  {!prefs.hideInternalByDefault && (
                    <div className="small muted num">
                      {p.currentCost ? (
                        <>
                          <span className="sr-only">Costo interno: </span>
                          Costo {money(p.currentCost)}
                        </>
                      ) : (
                        'Sin costo'
                      )}
                    </div>
                  )}
                </div>
              </Link>
              {coreReady && p.active && !p.archived && <AddToOrder product={p} stock={stock} />}
            </li>
          ))}
        </ul>
      )}

      {list.length > limit &&
        (preview ? (
          <Link className="btn btn-block catalog-more" to={allLink}>
            Ver los {list.length} productos
            <Icon name="back" className="flip" />
          </Link>
        ) : (
          <button className="btn btn-block catalog-more" onClick={() => setLimit((l) => l + PAGE)}>
            Mostrar más ({list.length - limit} restantes)
          </button>
        ))}

      <CartBar />
      <Dialog
        open={sheet === 'filtrar'}
        onClose={() => setSheet(null)}
        title="Filtrar"
        className="sheet"
        actions={
          <>
            <button type="button" className="btn" onClick={() => set('filtro', '')}>
              Quitar filtro
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setSheet(null)}>
              Ver {list.length} producto{list.length === 1 ? '' : 's'}
            </button>
          </>
        }
      >
        <ChipChoice legend="Mostrar" value={filter} options={FILTERS} onChange={(v) => set('filtro', v === 'activos' ? '' : v)} />
        {activeCats.length > 0 && (
          <ChipChoice legend="Categoría" value={cat} options={[{ value: '', label: 'Todas' }, ...activeCats.map((c) => ({ value: c.id, label: c.name }))]} onChange={(v) => set('categoria', v)} />
        )}
      </Dialog>
      <Dialog open={sheet === 'ordenar'} onClose={() => setSheet(null)} title="Ordenar por" className="sheet">
        <div className="sheet-options" role="radiogroup" aria-label="Ordenar por">
          {SORTS.map((s) => (
            <button
              key={s.value}
              type="button"
              role="radio"
              aria-checked={sort === s.value}
              className="sheet-option"
              onClick={() => {
                set('orden', s.value === 'nombre' ? '' : s.value);
                setSheet(null);
              }}
            >
              <span>{s.label}</span>
              {sort === s.value && <Icon name="check" />}
            </button>
          ))}
        </div>
      </Dialog>
    </section>
  );
}
