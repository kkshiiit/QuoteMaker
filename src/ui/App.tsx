import { lazy, Suspense, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { HashRouter, Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { SyncProvider, useSync } from '../sync/controller';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { saleStatus } from '../domain/sales';
import { productStock, stockBalances } from '../domain/stock';
import { APP_NAME, Icon, Wordmark, type IconName } from './components/Icon';
import { requestRouteFocus, ToastProvider, useAndroidBackCloses } from './components/ui';
import { Welcome } from './components/Welcome';
import { ModeSwitch, PaletteSwatches } from './components/QuickTheme';
import { useCoreReady, usePrefs } from './hooks';
import { applyTheme, resolveTheme } from './theme/theme';
import { initCore } from '../wasm/core';

/** Aviso si el núcleo de cálculo no pudo cargarse (navegador sin WebAssembly, archivo dañado…). */
function CoreUnavailable() {
  return (
    <div role="alert" className="card">
      <h1>No se pudo cargar el motor de cálculo</h1>
      <p>Esta pantalla necesita el motor de costos y precios. Recargá la página; si sigue pasando, actualizá el navegador.</p>
      <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
        Recargar
      </button>
    </div>
  );
}

/**
 * Pantalla con carga diferida que además espera al núcleo de cálculo (Rust → WebAssembly).
 * El chunk de la pantalla y el .wasm se descargan en paralelo; mientras tanto se ve el armazón.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function page(load: () => Promise<{ default: ComponentType<any> }>) {
  return lazy(async () => {
    const [mod, ok] = await Promise.all([load(), initCore().then(() => true, () => false)]);
    return ok ? mod : { default: CoreUnavailable };
  });
}

// El inicio se dibuja sin esperar al núcleo: los importes que dependen de él aparecen al cargarlo.
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Products = page(() => import('./pages/Products'));
const ProductDetail = page(() => import('./pages/ProductDetail'));
const Costs = page(() => import('./pages/Costs'));
const PurchaseEdit = page(() => import('./pages/PurchaseEdit'));
const ExpenseEdit = page(() => import('./pages/ExpenseEdit'));
const Quotes = page(() => import('./pages/Quotes'));
const QuoteEdit = page(() => import('./pages/QuoteEdit'));
const QuoteDocument = page(() => import('./pages/QuoteDocument'));
const Sales = page(() => import('./pages/Sales'));
const SaleEdit = page(() => import('./pages/SaleEdit'));
const More = page(() => import('./pages/More'));
const Customers = page(() => import('./pages/Customers'));
const Suppliers = page(() => import('./pages/Suppliers'));
const Overheads = page(() => import('./pages/Overheads'));
const Categories = page(() => import('./pages/Categories'));
const Stats = page(() => import('./pages/Stats'));
const Personalize = page(() => import('./pages/Personalize'));
const SettingsPage = page(() => import('./pages/SettingsPage'));
const BackupPage = page(() => import('./pages/BackupPage'));
const CloudPage = page(() => import('./pages/CloudPage'));
const About = page(() => import('./pages/About'));
const Stock = page(() => import('./pages/Stock'));
const ExpensesPanel = page(() => import('./pages/ExpensesPanel'));
const ShippingPage = page(() => import('./pages/ShippingPage'));
const CalculatorPage = page(() => import('./pages/CalculatorPage'));

/** La calculadora tiene su propia pantalla (pestaña «Calc.»); la dirección vieja sigue andando. */
function ToCalculator() {
  const loc = useLocation();
  return <Navigate to={`/calculadora${loc.search}`} replace />;
}

function ThemeApplier() {
  const [prefs] = usePrefs();
  const [systemDark, setSystemDark] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const fn = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  useEffect(() => {
    applyTheme(resolveTheme(prefs, systemDark));
  }, [prefs, systemDark]);
  return null;
}

const PRIMARY: Array<{ to: string; label: string; icon: IconName; end?: boolean }> = [
  { to: '/', label: 'Inicio', icon: 'home', end: true },
  { to: '/productos', label: 'Productos', icon: 'box' },
  { to: '/ventas', label: 'Pedidos', icon: 'clipboard' },
  { to: '/clientes', label: 'Clientes', icon: 'users' },
];

/**
 * Barra inferior (móvil), como el diseño de referencia: Inicio, Productos, Pedidos, Clientes,
 * Gastos y Calculadora. El resto está en el menú ☰.
 */
const BOTTOM: Array<{ to: string; label: string; aria?: string; icon: IconName; end?: boolean }> = [
  ...PRIMARY,
  { to: '/gastos', label: 'Gastos', aria: 'Panel de gastos', icon: 'coins' },
  { to: '/calculadora', label: 'Calc.', aria: 'Calc. · Calculadora de precios', icon: 'calculator' },
];

/** Pantallas de detalle: arriba van «volver» y las acciones de la ficha (como el diseño). */
function detailBack(path: string): string | null {
  if (/^\/productos\/(?!nuevo$)[^/]+$/.test(path)) return '/productos';
  if (/^\/ventas\/(?!nueva$)[^/]+$/.test(path)) return '/ventas';
  return null;
}
/** Pantallas sin barra inferior: la ficha de producto tiene su propio botón ancho abajo. */
const noBottomNav = (path: string) => /^\/productos\/(?!nuevo$)[^/]+$/.test(path);

/** Herramientas del día a día (menú lateral). */
const TOOLS: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/gastos', label: 'Panel de gastos', icon: 'wallet' },
  { to: '/calculadora', label: 'Calculadora de precios', icon: 'calculator' },
  { to: '/presupuestos', label: 'Presupuestos', icon: 'file' },
  { to: '/stock', label: 'Stock', icon: 'layers' },
  { to: '/envios', label: 'Envíos', icon: 'route' },
];

const SECONDARY: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/costos', label: 'Costos', icon: 'receipt' },
  { to: '/proveedores', label: 'Proveedores', icon: 'truck' },
  { to: '/gastos-generales', label: 'Gastos generales', icon: 'wallet' },
  { to: '/categorias', label: 'Categorías', icon: 'tag' },
  { to: '/estadisticas', label: 'Estadísticas', icon: 'chart' },
];

const SYSTEM: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/personalizacion', label: 'Personalización', icon: 'palette' },
  { to: '/configuracion', label: 'Ajustes', icon: 'settings' },
  { to: '/respaldo', label: 'Respaldo', icon: 'database' },
  { to: '/nube', label: 'Sincronización', icon: 'cloud' },
  { to: '/informacion', label: 'Información', icon: 'info' },
];

export const MORE_GROUPS = [
  { title: 'Herramientas', links: TOOLS },
  { title: 'Gestión', links: SECONDARY },
  { title: 'Sistema', links: SYSTEM },
];
export const MORE_LINKS = [...TOOLS, ...SECONDARY, ...SYSTEM];

/** Menú lateral (móvil): herramientas, gestión y sistema. */
function Drawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const loc = useLocation();
  useAndroidBackCloses(open, onClose);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc.pathname]);
  return (
    <dialog ref={ref} className="drawer" aria-label="Menú" onClose={onClose} onCancel={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      {open && (
        <div className="drawer-body">
          <div className="row-between">
            <span className="brand">
              <Wordmark size={46} />
            </span>
            <button className="btn btn-icon btn-ghost" aria-label="Cerrar menú" onClick={onClose}>
              <Icon name="x" />
            </button>
          </div>
          <section className="drawer-theme" aria-label="Tema rápido">
            <ModeSwitch compact />
            <PaletteSwatches size={36} />
          </section>
          {MORE_GROUPS.map((g) => (
            <nav key={g.title} aria-label={g.title}>
              <h2>{g.title}</h2>
              {g.links.map((l) => (
                <NavLink key={l.to} to={l.to}>
                  <Icon name={l.icon} />
                  {l.label}
                </NavLink>
              ))}
            </nav>
          ))}
          <div style={{ marginTop: 16 }}>
            <SyncChip />
          </div>
        </div>
      )}
    </dialog>
  );
}

export function SyncChip() {
  const s = useSync();
  let dot = '';
  let text = 'Solo en este dispositivo';
  if (s.configured && !s.userEmail) text = 'Nube: sin sesión';
  if (s.configured && s.userEmail) {
    if (s.counts.conflict) {
      dot = 'dot-danger';
      text = `${s.counts.conflict} conflicto${s.counts.conflict > 1 ? 's' : ''}`;
    } else if (s.counts.error || !s.online) {
      dot = 'dot-warn';
      text = s.online ? 'Error de sincronización' : 'Sin conexión';
    } else if (s.syncing || s.counts.pending) {
      dot = 'dot-warn';
      text = s.syncing ? 'Sincronizando…' : `${s.counts.pending} pendiente${s.counts.pending > 1 ? 's' : ''}`;
    } else {
      dot = 'dot-ok';
      text = 'Sincronizado';
    }
  }
  return (
    <Link to="/nube" className="sync-chip" aria-label={`Estado de sincronización: ${text}`}>
      <span className={`dot ${dot}`} aria-hidden="true" />
      {text}
    </Link>
  );
}

function RouteFocus() {
  const loc = useLocation();
  const [first, setFirst] = useState(true);
  useEffect(() => {
    if (first) {
      setFirst(false);
      return;
    }
    window.scrollTo(0, 0);
    // El h1 de la nueva pantalla toma el foco al montarse (ver PageHeader), nunca después de que
    // la persona ya empezó a escribir en un campo.
    requestRouteFocus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc.pathname]);
  return null;
}

function UpdateBanner() {
  const [apply, setApply] = useState<null | (() => void)>(null);
  useEffect(() => {
    const fn = (e: Event) => setApply(() => (e as CustomEvent<() => void>).detail);
    window.addEventListener('qm-update-available', fn);
    return () => window.removeEventListener('qm-update-available', fn);
  }, []);
  if (!apply) return null;
  return (
    <div className="card row-between" role="status" style={{ marginBottom: 16 }}>
      <span>Hay una versión nueva de {APP_NAME}.</span>
      <button className="btn btn-primary btn-sm" onClick={apply}>
        Actualizar
      </button>
    </div>
  );
}

/** Punto de estado de sincronización sobre el botón de menú (sólo si la nube está configurada). */
function SyncDot() {
  const s = useSync();
  if (!s.configured || !s.userEmail) return null;
  const cls = s.counts.conflict ? 'dot-danger' : s.counts.error || !s.online || s.syncing || s.counts.pending ? 'dot-warn' : 'dot-ok';
  return <span className={`dot sync-dot ${cls}`} aria-hidden="true" />;
}

/** Avisos (stock bajo) y pedidos por entregar, con contador. */
function TopActions() {
  // Los saldos los suma el núcleo (WebAssembly): hasta que carga, los contadores no se muestran.
  const coreReady = useCoreReady();
  const counts = useLiveQuery(async () => {
    if (!coreReady) return undefined;
    const [products, moves, sales] = await Promise.all([db.products.filter((p) => !p.archived && !!p.trackStock).toArray(), db.stockMoves.toArray(), db.sales.toArray()]);
    const b = stockBalances(moves);
    return { low: products.filter((p) => productStock(p, b).low).length, orders: sales.filter((x) => saleStatus(x) === 'confirmado').length };
  }, [coreReady]);
  return (
    <div className="topbar-actions">
      <Link to="/stock?filtro=bajo" className="btn btn-icon btn-ghost icon-badge" aria-label={`Avisos de stock bajo: ${counts?.low ?? 0}`}>
        <Icon name="bell" />
        {!!counts?.low && <span className="count">{counts.low}</span>}
      </Link>
      <Link to="/ventas?estado=pendientes" className="btn btn-icon btn-ghost icon-badge" aria-label={`Pedidos por entregar: ${counts?.orders ?? 0}`}>
        <Icon name="cart" />
        {!!counts?.orders && <span className="count">{counts.orders}</span>}
      </Link>
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const loc = useLocation();
  const [menu, setMenu] = useState(false);
  const back = detailBack(loc.pathname);
  const hideNav = noBottomNav(loc.pathname);
  return (
    <div className={`app ${hideNav ? 'no-bottom-nav' : ''}`}>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>
        Saltar al contenido
      </a>
      <nav className="sidebar" aria-label="Navegación principal">
        <Link to="/" className="brand sidebar-brand">
          <Wordmark size={58} />
        </Link>
        {PRIMARY.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end}>
            <Icon name={l.icon} />
            {l.label}
          </NavLink>
        ))}
        <NavLink to="/presupuestos">
          <Icon name="file" />
          Presupuestos
        </NavLink>
        <h2>Herramientas</h2>
        {TOOLS.filter((l) => l.to !== '/presupuestos').map((l) => (
          <NavLink key={l.to} to={l.to}>
            <Icon name={l.icon} />
            {l.label}
          </NavLink>
        ))}
        <h2>Gestión</h2>
        {SECONDARY.map((l) => (
          <NavLink key={l.to} to={l.to}>
            <Icon name={l.icon} />
            {l.label}
          </NavLink>
        ))}
        <h2>Sistema</h2>
        {SYSTEM.map((l) => (
          <NavLink key={l.to} to={l.to}>
            <Icon name={l.icon} />
            {l.label}
          </NavLink>
        ))}
        <div className="sync-chip-wrap" style={{ marginTop: 'auto', paddingTop: 16 }}>
          <SyncChip />
        </div>
      </nav>
      <header className="topbar">
        {back ? (
          <Link to={back} className="btn btn-icon topbar-back" aria-label="Volver">
            <Icon name="back" />
          </Link>
        ) : (
          <button type="button" className="btn btn-icon btn-ghost topbar-menu" aria-label="Menú" aria-haspopup="dialog" onClick={() => setMenu(true)}>
            <Icon name="menu" />
            <SyncDot />
          </button>
        )}
        <Link to="/" className="topbar-brand">
          <Wordmark size={60} />
        </Link>
        {back ? <div id="topbar-slot" className="topbar-actions" /> : <TopActions />}
      </header>
      <main id="main" className="main" tabIndex={-1}>
        <UpdateBanner />
        <div key={loc.pathname} className="page-enter">
          {children}
        </div>
      </main>
      {!hideNav && (
        <nav className="bottom-nav bottom-nav-6" aria-label="Navegación principal">
          {BOTTOM.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} aria-label={l.aria}>
              <span className="nav-pill">
                <Icon name={l.icon} />
              </span>
              <span aria-hidden={l.aria ? true : undefined}>{l.label}</span>
            </NavLink>
          ))}
        </nav>
      )}
      <Drawer open={menu} onClose={() => setMenu(false)} />
    </div>
  );
}

function Loading() {
  return (
    <p className="muted" role="status">
      Cargando…
    </p>
  );
}

export function App() {
  return (
    <ToastProvider>
      <SyncProvider>
        <ThemeApplier />
        <HashRouter>
          <RouteFocus />
          <Welcome />
          <Shell>
            <Suspense fallback={<Loading />}>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/productos" element={<Products />} />
                <Route path="/productos/:id" element={<ProductDetail />} />
                <Route path="/costos" element={<Navigate to="/costos/compras" replace />} />
                <Route path="/costos/calculadora" element={<ToCalculator />} />
                <Route path="/costos/:tab" element={<Costs />} />
                <Route path="/calculadora" element={<CalculatorPage />} />
                <Route path="/costos/compras/:id" element={<PurchaseEdit />} />
                <Route path="/costos/gastos/:id" element={<ExpenseEdit />} />
                <Route path="/presupuestos" element={<Quotes />} />
                <Route path="/presupuestos/:id" element={<QuoteEdit />} />
                <Route path="/presupuestos/:id/documento" element={<QuoteDocument />} />
                <Route path="/ventas" element={<Sales />} />
                <Route path="/ventas/:id" element={<SaleEdit />} />
                <Route path="/mas" element={<More />} />
                <Route path="/stock" element={<Stock />} />
                <Route path="/gastos" element={<ExpensesPanel />} />
                <Route path="/envios" element={<ShippingPage />} />
                <Route path="/clientes" element={<Customers />} />
                <Route path="/clientes/:id" element={<Customers />} />
                <Route path="/proveedores" element={<Suppliers />} />
                <Route path="/proveedores/:id" element={<Suppliers />} />
                <Route path="/gastos-generales" element={<Overheads />} />
                <Route path="/gastos-generales/:id" element={<Overheads />} />
                <Route path="/categorias" element={<Categories />} />
                <Route path="/estadisticas" element={<Stats />} />
                <Route path="/personalizacion" element={<Personalize />} />
                <Route path="/configuracion" element={<SettingsPage />} />
                <Route path="/ajustes" element={<Navigate to="/configuracion" replace />} />
                <Route path="/respaldo" element={<BackupPage />} />
                <Route path="/nube" element={<CloudPage />} />
                <Route path="/informacion" element={<About />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </Shell>
        </HashRouter>
      </SyncProvider>
    </ToastProvider>
  );
}

function NotFound() {
  return (
    <div className="empty">
      <h1 id="page-title" tabIndex={-1}>
        Página no encontrada
      </h1>
      <p>La dirección no existe.</p>
      <Link className="btn btn-primary" to="/">
        Ir al inicio
      </Link>
    </div>
  );
}
