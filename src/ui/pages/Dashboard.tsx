import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { isDatabaseEmpty, loadDemoData } from '../../data/demo';
import { db } from '../../data/db';
import { todayIso } from '../../data/defaults';
import { D, sum } from '../../domain/money';
import { isPastValidity, quoteTotals } from '../../domain/quote';
import { saleStatus, summarizeSales } from '../../domain/sales';
import { productStock, stockBalances } from '../../domain/stock';
import { APP_NAME, Icon, Wordmark } from '../components/Icon';
import { HomeCatalog } from '../components/HomeCatalog';
import { BackupReminder } from '../components/BackupReminder';
import { InternalLabel, PageHeader, StatusBadge } from '../components/ui';
import { useCoreReady, useMoney, usePrefs, useSettings, pct, plural } from '../hooks';
import { marginPct } from '../../domain/pricing';

export default function Dashboard() {
  const settings = useSettings();
  const money = useMoney();
  const [prefs, setPrefs] = usePrefs();
  const [loadingDemo, setLoadingDemo] = useState(false);
  const data = useLiveQuery(async () => {
    const [products, quotes, purchases, expenses, customers, sales] = await Promise.all([
      db.products.toArray(),
      db.quotes.orderBy('updatedAt').reverse().toArray(),
      db.purchases.toArray(),
      db.expenses.toArray(),
      db.customers.count(),
      db.sales.toArray(),
    ]);
    const categories = await db.categories.toArray();
    const moves = await db.stockMoves.toArray();
    return { products, quotes, purchases, expenses, customers, sales, moves, categories };
  }, []);

  const view = useMemo(() => {
    if (!data) return null;
    const today = todayIso();
    const monthStart = `${today.slice(0, 7)}-01`;
    const staleLimit = new Date(Date.now() - settings.costStaleDays * 86400000).toISOString();
    const activeProducts = data.products.filter((p) => !p.archived && p.active);
    const noCost = activeProducts.filter((p) => !p.currentCost);
    const stale = activeProducts.filter((p) => p.currentCost && p.costUpdatedAt && p.costUpdatedAt < staleLimit);
    const sent = data.quotes.filter((q) => q.status === 'sent');
    const pastValidity = sent.filter((q) => isPastValidity(q, today));
    const acceptedMonth = data.quotes.filter((q) => q.status === 'accepted' && (q.frozen?.issueDate ?? q.issueDate) >= monthStart);
    const unassigned = data.expenses.filter((e) => e.status === 'unassigned');
    const monthPurchases = data.purchases.filter((p) => !p.voided && p.date >= monthStart);
    const activity = data.quotes
      .flatMap((q) => q.events.map((e) => ({ ...e, quote: q })))
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 6);
    const toDeliver = data.sales.filter((x) => saleStatus(x) === 'confirmado');
    const firstDataAt = [...data.products, ...data.sales, ...data.quotes].map((x) => x.createdAt).sort()[0] ?? null;
    return { firstDataAt, toDeliver, monthStart, noCost, stale, sent, pastValidity, acceptedMonth, unassigned, monthPurchases, activity, activeProducts };
  }, [data, settings.costStaleDays]);

  // Importes, ventas y stock: los calcula el núcleo (WebAssembly). Hasta que carga se muestra «…».
  const coreReady = useCoreReady();
  const totals = useMemo(() => {
    if (!data || !view || !coreReady) return null;
    const accTotals = view.acceptedMonth.map((q) => quoteTotals(q));
    const accRevenue = sum(accTotals.map((t) => t.internal.revenueNet));
    const accProfit = sum(accTotals.map((t) => t.internal.profit));
    const salesMonth = summarizeSales(data.sales.filter((x) => x.date >= view.monthStart));
    const balances = stockBalances(data.moves);
    const lowStock = view.activeProducts.filter((p) => p.trackStock && productStock(p, balances).low);
    return { sentTotal: sum(view.sent.map((q) => quoteTotals(q).totals.total)), accRevenue, accProfit, salesMonth, lowStock };
  }, [data, view, coreReady]);
  const pending = <span aria-busy="true">…</span>;

  if (!data || !view) return <p role="status">Cargando…</p>;

  const steps = [
    { done: !!settings.businessName, label: 'Cargá los datos de tu negocio', to: '/configuracion' },
    { done: data.products.length > 0, label: 'Agregá tu primer producto', to: '/productos/nuevo' },
    { done: data.purchases.length > 0, label: 'Registrá una compra para calcular el costo real', to: '/costos/compras/nueva' },
    { done: data.customers > 0, label: 'Agregá un cliente', to: '/clientes/nuevo' },
    { done: data.quotes.length > 0, label: 'Creá tu primer presupuesto', to: '/presupuestos' },
  ];
  const pendingSteps = steps.filter((s) => !s.done);
  const hide = prefs.hideInternalByDefault;
  const brandNew = data.products.length === 0 && data.quotes.length === 0 && data.sales.length === 0;

  return (
    <>
      {/* Como el diseño: el inicio arranca con el buscador y el catálogo; el título queda para lectores de pantalla. */}
      <PageHeader hidden title={settings.businessName ? `Hola, ${settings.businessName}` : 'Inicio'} />

      <HomeCatalog
        empty={
          <section className="card catalog-empty" aria-labelledby="cat-empty-h">
            <span className="catalog-empty-icon" aria-hidden="true">
              <Icon name="box" />
            </span>
            <h2 id="cat-empty-h">Tu catálogo está vacío</h2>
            <p className="muted">Cargá lo que vendés con foto, precio, colores y stock. Lo vas a ver acá apenas abras la app.</p>
            <div className="actions">
              <Link className="btn btn-primary" to="/productos/nuevo">
                <Icon name="plus" />
                Nuevo producto
              </Link>
              {data.quotes.length === 0 && data.sales.length === 0 && (
                <button
                  type="button"
                  className="btn"
                  disabled={loadingDemo}
                  onClick={async () => {
                    if (!(await isDatabaseEmpty())) return;
                    setLoadingDemo(true);
                    try {
                      await loadDemoData();
                      window.scrollTo({ top: 0 });
                    } finally {
                      setLoadingDemo(false);
                    }
                  }}
                >
                  {loadingDemo ? 'Cargando ejemplo…' : 'Probar con datos de ejemplo'}
                </button>
              )}
            </div>
          </section>
        }
      />

      {pendingSteps.length > 0 && (
        <section className="card" aria-labelledby="onb">
          <div className="card-header">
            <h2 id="onb">Primeros pasos</h2>
            <span className="small muted">
              {steps.length - pendingSteps.length} de {steps.length} hechos
            </span>
          </div>
          {/* Lo que queda a medias se recuerda mejor (Zeigarnik): la barra muestra cuánto falta. */}
          <div className="steps-meter" role="progressbar" aria-label="Primeros pasos hechos" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={steps.length - pendingSteps.length}>
            <span style={{ width: `${((steps.length - pendingSteps.length) / steps.length) * 100}%` }} />
          </div>
          <ol className="list" style={{ border: 0, boxShadow: 'none' }}>
            {steps.map((s) => (
              <li key={s.label}>
                <Link className="list-item" to={s.to}>
                  <span className={`badge ${s.done ? 'badge-ok' : ''}`}>
                    <Icon name={s.done ? 'check' : 'plus'} />
                    {s.done ? 'Hecho' : 'Pendiente'}
                  </span>
                  <span className="grow">{s.label}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      <BackupReminder firstDataAt={view.firstDataAt} />

      {data.products.length === 0 && data.quotes.length === 0 && data.sales.length === 0 && (
        <section className="card intro-hero" aria-labelledby="intro-h" style={{ marginTop: 16 }}>
          <div className="intro-hero-head">
            <Wordmark size={72} />
            <div>
              <h2 id="intro-h" className="intro-title">
                Bienvenido a {APP_NAME}
              </h2>
              <p className="muted">Costos reales, precios, ventas y presupuestos de tu negocio, siempre a mano y privados.</p>
            </div>
          </div>
          <ul className="intro-points">
            <li>
              <Icon name="cart" />
              <span>
                <strong>Ventas</strong> en el local y online (WhatsApp, Instagram, Facebook, TikTok), con historial por cliente.
              </span>
            </li>
            <li>
              <Icon name="share" />
              <span>
                <strong>Compartí productos</strong> con fotos, videos, descripción y links directos a tus redes.
              </span>
            </li>
            <li>
              <Icon name="file" />
              <span>
                <strong>Presupuestos</strong> en PDF o WhatsApp sin mostrar nunca tus costos ni márgenes.
              </span>
            </li>
            <li>
              <Icon name="palette" />
              <span>
                <strong>A tu gusto:</strong> tema claro u oscuro, paletas clásicas, (+) Pasteles o tu propio color.
              </span>
            </li>
          </ul>
          <div className="actions">
            <Link className="btn btn-primary" to="/configuracion">
              <Icon name="settings" />
              Configurar mi negocio
            </Link>
            <Link className="btn" to="/personalizacion">
              <Icon name="palette" />
              Elegir colores
            </Link>
          </div>
        </section>
      )}


      {/* Prägnanz: la primera vez no se muestran tableros en cero; aparecen con los primeros datos. */}
      {!brandNew && (
        <>
      {/* Miller: los números van en dos bloques chicos con título, no en una fila de siete. */}
      <section aria-labelledby="k" style={{ marginTop: 20 }}>
        <h2 id="k" className="section-title">
          Ventas y pedidos
        </h2>
        <div className="kpis">
          <Link className="kpi" to="/ventas?periodo=mes">
            <div className="label">Ventas del mes</div>
            <div className="value">{totals ? money(totals.salesMonth.total) : pending}</div>
            <div className="context">
              {totals ? (
                <>
                  {plural(totals.salesMonth.count, 'venta', 'ventas')} · local {totals.salesMonth.byChannel.presencial.count} · online {totals.salesMonth.byChannel.online.count}
                </>
              ) : (
                pending
              )}
            </div>
          </Link>
          <Link className="kpi" to="/ventas?estado=pendientes">
            <div className="label">Pedidos por entregar</div>
            <div className="value">{view.toDeliver.length}</div>
            <div className="context">{view.toDeliver.length ? 'Confirmados, esperando entrega' : 'Nada pendiente de entrega'}</div>
          </Link>
          {!!totals?.lowStock.length && (
            <Link className="kpi" to="/stock?filtro=bajo">
              <div className="label">Stock bajo</div>
              <div className="value warn-text">{totals.lowStock.length}</div>
              <div className="context">{totals.lowStock.slice(0, 3).map((p) => p.name).join(' · ')}</div>
            </Link>
          )}
        </div>
      </section>

      <section aria-labelledby="k2" style={{ marginTop: 16 }}>
        <div className="row-between section-head">
          <h2 id="k2" className="section-title">
            Presupuestos y costos
          </h2>
          <Link className="btn btn-sm" to="/presupuestos?nuevo=1">
            <Icon name="plus" />
            Nuevo presupuesto
          </Link>
        </div>
        <div className="kpis">
          <Link className="kpi" to="/presupuestos?estado=sent">
            <div className="label">Presupuestos enviados</div>
            <div className="value">{view.sent.length}</div>
            <div className="context">{view.sent.length ? <>{totals ? money(totals.sentTotal) : pending} esperando respuesta</> : 'Nada pendiente de respuesta'}</div>
          </Link>
          <Link className="kpi" to="/presupuestos?estado=accepted">
            <div className="label">Aceptados este mes</div>
            <div className="value">{view.acceptedMonth.length}</div>
            <div className="context">{totals ? money(totals.accRevenue) : pending} vendidos (sin impuestos)</div>
          </Link>
          <Link className="kpi" to="/productos?filtro=sin-costo">
            <div className="label">Costos a revisar</div>
            <div className="value">{view.noCost.length + view.stale.length}</div>
            <div className="context">
              {view.noCost.length} sin costo · {view.stale.length} con más de {settings.costStaleDays} días
            </div>
          </Link>
          <Link className="kpi" to="/costos/gastos">
            <div className="label">Gastos sin asignar</div>
            <div className="value">{view.unassigned.length}</div>
            <div className="context">{coreReady ? money(sum(view.unassigned.map((e) => e.amount))) : pending} aún no impactan en costos</div>
          </Link>
        </div>
      </section>

      <div className="grid grid-2" style={{ marginTop: 16 }}>
        <section className="card" aria-labelledby="rent">
          <div className="card-header">
            <h2 id="rent">Rentabilidad del mes</h2>
            <button className="btn btn-sm btn-ghost" onClick={() => setPrefs({ hideInternalByDefault: !hide })} aria-pressed={hide}>
              <Icon name={hide ? 'eye' : 'eyeOff'} />
              {hide ? 'Mostrar' : 'Ocultar'}
            </button>
          </div>
          <InternalLabel />
          {hide ? (
            <p className="muted" style={{ marginTop: 8 }}>
              Datos internos ocultos.
            </p>
          ) : (
            <dl className="dl" style={{ marginTop: 8 }}>
              <dt>Ventas aceptadas (neto)</dt>
              <dd>{totals ? money(totals.accRevenue) : pending}</dd>
              <dt>Ganancia estimada</dt>
              <dd className={totals && D(totals.accProfit).lt(0) ? 'danger-text' : ''}>{totals ? money(totals.accProfit) : pending}</dd>
              <dt>Margen</dt>
              <dd>{totals ? pct(marginPct(totals.accRevenue, totals.accRevenue.minus(totals.accProfit))) : pending}</dd>
              <dt>Compras del mes</dt>
              <dd>{view.monthPurchases.length}</dd>
            </dl>
          )}
          <p className="small muted" style={{ marginTop: 10 }}>
            Ganancia = ventas aceptadas − costo real congelado en cada presupuesto − costo de envío.
          </p>
        </section>

        <section className="card" aria-labelledby="act">
          <h2 id="act">Actividad reciente</h2>
          {view.activity.length === 0 ? (
            <p className="muted">Todavía no hay actividad. Cuando crees presupuestos, vas a ver acá su historial.</p>
          ) : (
            <ul className="list" style={{ border: 0, boxShadow: 'none' }}>
              {view.activity.map((a) => (
                <li key={`${a.quote.id}-${a.at}-${a.type}`}>
                  <Link className="list-item" to={`/presupuestos/${a.quote.id}`}>
                    <div className="grow">
                      <div className="title">
                        {a.quote.number} · {a.quote.customerSnapshot.name || 'Sin cliente'}
                      </div>
                      <div className="sub">{a.detail}</div>
                    </div>
                    <div className="end">
                      <StatusBadge status={a.quote.status} />
                      <div className="small muted">{new Date(a.at).toLocaleDateString('es-AR')}</div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

        </>
      )}

      {view.pastValidity.length > 0 && (
        <section className="card" aria-labelledby="venc" style={{ marginTop: 16 }}>
          <h2 id="venc">
            <Icon name="alert" className="sr-only" />
            Validez vencida
          </h2>
          <p className="muted small">Estos presupuestos enviados pasaron su fecha de validez. El estado no cambia solo: decidí vos si marcarlos como vencidos.</p>
          <ul className="list" style={{ marginTop: 8 }}>
            {view.pastValidity.map((q) => (
              <li key={q.id}>
                <Link className="list-item" to={`/presupuestos/${q.id}`}>
                  <span className="grow">
                    {q.number} · {q.customerSnapshot.name}
                  </span>
                  <span className="badge badge-warn">Venció {new Date(`${q.validUntil}T12:00:00`).toLocaleDateString('es-AR')}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
