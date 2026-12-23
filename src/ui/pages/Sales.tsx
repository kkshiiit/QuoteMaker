import { useLiveQuery } from 'dexie-react-hooks';
import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { db } from '../../data/db';
import { D } from '../../domain/money';
import { computeSaleTotals, saleCounts, salePayments, saleStatus, summarizeSales } from '../../domain/sales';
import { ORDER_STATUS_LABELS, SALE_CHANNEL_LABELS, type Sale, type SaleChannel } from '../../domain/types';
import { Icon } from '../components/Icon';
import { Dialog, EmptyState, InternalLabel, PageHeader } from '../components/ui';
import { ChipChoice, ChipRow } from '../components/Chips';
import { useMoney, usePrefs, plural } from '../hooks';
import { matches } from '../search';

const PAGE = 50;
type Filter = '' | SaleChannel;

export function ChannelBadge({ channel, platform, compact = false }: { channel: SaleChannel; platform?: string; compact?: boolean }) {
  const online = channel === 'online';
  return (
    <span className={`badge ${online ? 'badge-accent' : ''}`}>
      <Icon name={online ? 'globe' : 'store'} />
      {compact ? (
        online ? (
          <>
            <span className="sr-only">Online · </span>
            {platform || 'Online'}
          </>
        ) : (
          'Local'
        )
      ) : online ? (
        `Online${platform ? ` · ${platform}` : ''}`
      ) : (
        'En el local'
      )}
    </span>
  );
}

const ORDER_STATUS_SHORT = { borrador: 'Borrador', confirmado: 'Por entregar', entregado: 'Entregado', cancelado: 'Cancelado' } as const;

export function OrderBadge({ sale }: { sale: Pick<Sale, 'status' | 'cancelled'> }) {
  const st = saleStatus(sale);
  if (st === 'entregado' && !sale.status) return null;
  const cls = st === 'cancelado' ? 'badge-warn' : st === 'entregado' ? 'badge-ok' : st === 'borrador' ? '' : 'badge-accent';
  return (
    <span className={`badge ${cls}`} title={ORDER_STATUS_LABELS[st]}>
      {ORDER_STATUS_SHORT[st]}
    </span>
  );
}

export default function Sales() {
  const [params, setParams] = useSearchParams();
  const money = useMoney();
  const [prefs] = usePrefs();
  const [q, setQ] = useState('');
  const query = useDeferredValue(q);
  const [limit, setLimit] = useState(PAGE);
  const channel = (params.get('canal') ?? '') as Filter;
  const state = params.get('estado') ?? '';
  const period = params.get('periodo') ?? 'todo';
  const sales = useLiveQuery(() => db.sales.orderBy('date').reverse().toArray(), []);

  const since = useMemo(() => {
    const d = new Date();
    if (period === 'mes') return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
    if (period === '30') return new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    return '';
  }, [period]);

  const inPeriod = useMemo(() => (sales ?? []).filter((s) => !since || s.date >= since), [sales, since]);
  const summary = useMemo(() => summarizeSales(inPeriod), [inPeriod]);
  const rows = useMemo(
    () =>
      inPeriod
        .filter((s) => !channel || s.channel === channel)
        .filter((s) => {
          const st = saleStatus(s);
          if (!state) return true;
          if (state === 'pendientes') return st === 'borrador' || st === 'confirmado';
          if (state === 'saldo') return st !== 'cancelado' && !!s.payments && !salePayments(s, computeSaleTotals(s).total).fullyPaid;
          return st === state;
        })
        .filter((s) => matches(`${s.number} ${s.customerName} ${s.platform} ${s.items.map((i) => i.description).join(' ')}`, query))
        .map((s) => {
          const total = computeSaleTotals(s).total;
          return { s, total, balance: salePayments(s, total).balance };
        }),
    [inPeriod, channel, query, state],
  );

  const [sheet, setSheet] = useState(false);
  const counts = useMemo(() => {
    let pendientes = 0;
    let saldo = 0;
    for (const s of inPeriod) {
      const st = saleStatus(s);
      if (st === 'borrador' || st === 'confirmado') pendientes++;
      if (st !== 'cancelado' && !!s.payments && !salePayments(s, computeSaleTotals(s).total).fullyPaid) saldo++;
    }
    return { pendientes, saldo };
  }, [inPeriod]);

  const setParam = (k: string, v: string) => {
    const n = new URLSearchParams(params);
    if (v) n.set(k, v);
    else n.delete(k);
    setParams(n, { replace: true });
  };

  return (
    <>
      <PageHeader
        title="Pedidos y ventas"
        subtitle="Pedidos e historial de lo vendido, en el local y online."
        actions={
          <div className="fab-group">
            <Link className="btn fab fab-secondary" to="/ventas/nueva?tipo=pedido">
              <Icon name="truck" />
              <span className="fab-text">Nuevo pedido</span>
            </Link>
            <Link className="btn btn-primary fab" to="/ventas/nueva">
              <Icon name="plus" />
              <span className="fab-text">Registrar venta</span>
            </Link>
          </div>
        }
      />
      {sales && sales.length === 0 ? (
        <EmptyState
          icon="cart"
          title="Todavía no registraste ventas"
          text="Anotá cada venta presencial en el local o venta online (WhatsApp, Instagram, Facebook, TikTok…). Podés asociarla a un cliente o dejarla como consumidor final."
          action={
            <Link className="btn btn-primary" to="/ventas/nueva">
              <Icon name="plus" />
              Registrar la primera venta
            </Link>
          }
        />
      ) : (
        <>
          <section className="kpis" aria-label="Resumen de ventas" style={{ marginBottom: 16 }}>
            <div className="card kpi">
              <div className="label">Total vendido</div>
              <div className="value num" data-testid="sales-total">
                {money(summary.total)}
              </div>
              <div className="context">{summary.count} venta{summary.count === 1 ? '' : 's'}</div>
            </div>
            <div className="card kpi">
              <div className="label">
                <Icon name="store" /> En el local
              </div>
              <div className="value num" data-testid="sales-presencial">
                {money(summary.byChannel.presencial.total)}
              </div>
              <div className="context">{plural(summary.byChannel.presencial.count, 'venta', 'ventas')}</div>
            </div>
            <div className="card kpi">
              <div className="label">
                <Icon name="globe" /> Online
              </div>
              <div className="value num" data-testid="sales-online">
                {money(summary.byChannel.online.total)}
              </div>
              <div className="context">
                {summary.byPlatform.length ? summary.byPlatform.map((p) => `${p.platform} ${p.count}`).join(' · ') : `${plural(summary.byChannel.online.count, 'venta', 'ventas')}`}
              </div>
            </div>
            {!prefs.hideInternalByDefault && (
              <div className="card kpi">
                <div className="label">
                  Ganancia <InternalLabel text="Interno" />
                </div>
                <div className="value num">{money(summary.profit)}</div>
                <div className="context">Con costos congelados al vender</div>
              </div>
            )}
          </section>

          <div className="catalog-search" role="search">
            <label htmlFor="ssearch" className="sr-only">
              Buscar ventas
            </label>
            <input id="ssearch" className="input" type="search" placeholder="Buscar por número, cliente o producto…" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
          </div>
          {/* Estados como pestañas de pastillas (Jakob: como «Mis ventas» de Mercado Libre); canal y período en Filtrar (Hick). */}
          <ChipRow<string>
            label="Estado"
            value={state}
            onChange={(v) => setParam('estado', v)}
            options={[
              { value: '', label: 'Todos' },
              { value: 'pendientes', label: 'Por entregar', count: counts.pendientes },
              { value: 'saldo', label: 'Con saldo', count: counts.saldo },
              { value: 'entregado', label: 'Entregados' },
              { value: 'cancelado', label: 'Cancelados' },
            ]}
          />
          <div className="catalog-bar">
            <p className="small muted catalog-count" aria-live="polite">
              {sales === undefined ? 'Cargando…' : `${rows.length} venta${rows.length === 1 ? '' : 's'}`}
            </p>
            <div className="catalog-tools">
              <button type="button" className={`chip ${channel || period !== 'todo' ? 'chip-on' : ''}`} onClick={() => setSheet(true)} aria-haspopup="dialog">
                <Icon name="settings" />
                {channel || period !== 'todo' ? [channel ? SALE_CHANNEL_LABELS[channel] : '', period === 'mes' ? 'Este mes' : period === '30' ? 'Últimos 30 días' : ''].filter(Boolean).join(' · ') : 'Filtrar'}
              </button>
            </div>
          </div>
          <Dialog
            open={sheet}
            onClose={() => setSheet(false)}
            title="Filtrar ventas"
            className="sheet"
            actions={
              <>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    const n = new URLSearchParams(params);
                    n.delete('canal');
                    n.delete('periodo');
                    setParams(n, { replace: true });
                  }}
                >
                  Quitar filtros
                </button>
                <button type="button" className="btn btn-primary" onClick={() => setSheet(false)}>
                  Ver {rows.length} venta{rows.length === 1 ? '' : 's'}
                </button>
              </>
            }
          >
            <ChipChoice<Filter>
              legend="Canal"
              value={channel}
              onChange={(v) => setParam('canal', v)}
              options={[
                { value: '', label: 'Todos' },
                { value: 'presencial', label: SALE_CHANNEL_LABELS.presencial, icon: 'store' },
                { value: 'online', label: SALE_CHANNEL_LABELS.online, icon: 'globe' },
              ]}
            />
            <ChipChoice<string>
              legend="Período"
              value={period}
              onChange={(v) => setParam('periodo', v === 'todo' ? '' : v)}
              options={[
                { value: 'todo', label: 'Todo' },
                { value: 'mes', label: 'Este mes' },
                { value: '30', label: 'Últimos 30 días' },
              ]}
            />
          </Dialog>

          {summary.byCustomer.length > 0 && (
            <details className="card" style={{ marginBottom: 12 }}>
              <summary>
                <strong>Ventas por cliente</strong>
              </summary>
              <ul className="list" style={{ marginTop: 10 }}>
                {summary.byCustomer.slice(0, 15).map((c) => (
                  <li key={c.key} className="list-item">
                    <span className="grow">
                      <span className="title">{c.name}</span>
                      <span className="sub"> · {plural(c.count, 'compra', 'compras')}</span>
                    </span>
                    <span className="end num">{money(c.total)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          <ul className="list" style={{ marginTop: 8 }}>
            {rows.slice(0, limit).map(({ s, total, balance }) => (
              <li key={s.id}>
                <Link className="list-item" to={`/ventas/${s.id}`}>
                  <div className="grow">
                    <div className="title">
                      {s.number} · {s.customerName || 'Consumidor final'}
                    </div>
                    <div className="sub">
                      {new Date(`${s.date}T12:00:00`).toLocaleDateString('es-AR')} · {plural(s.items.length, 'ítem', 'ítems')} · {s.paymentMethod}
                      {s.delivery?.mode === 'envio' && ` · Envío${s.delivery.date ? ` ${new Date(`${s.delivery.date}T12:00:00`).toLocaleDateString('es-AR')}` : ''}`}
                      {saleCounts(s) && balance !== '0.00' && D(balance).gt(0) && <strong className="warn-text saldo-line">Saldo {money(balance)}</strong>}
                    </div>
                  </div>
                  <div className="end">
                    <div className={`num ${!saleCounts(s) ? 'muted' : ''}`} style={{ fontWeight: 650, textDecoration: s.cancelled ? 'line-through' : undefined }}>
                      {money(total)}
                    </div>
                    {s.cancelled ? <span className="badge badge-warn">Cancelada</span> : s.status && s.status !== 'entregado' ? <OrderBadge sale={s} /> : <ChannelBadge channel={s.channel} platform={s.platform} compact />}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {rows.length > limit && (
            <button className="btn btn-block" style={{ marginTop: 12 }} onClick={() => setLimit((l) => l + PAGE)}>
              Mostrar más
            </button>
          )}
        </>
      )}
    </>
  );
}
