import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { db } from '../../data/db';
import { todayIso } from '../../data/defaults';
import { expenseLedger } from '../../domain/costing';
import { D, round, sum, toDec } from '../../domain/money';
import { elapsedDays, periodOf, shiftPeriod, type PeriodKind } from '../../domain/periods';
import type { Expense } from '../../domain/types';
import { Icon, type IconName } from '../components/Icon';
import { EmptyState, InternalLabel, PageHeader, Segmented } from '../components/ui';
import { useMoney } from '../hooks';

/** Ícono de cada rubro (como el diseño de referencia). */
const expenseIcon = (c: string): IconName =>
  /madera|tabla|mdf/i.test(c)
    ? 'wood'
    : /luz|electric/i.test(c)
      ? 'zap'
      : /vi[aá]tico|nafta|combust|peaje|estacion|auto|viaje/i.test(c)
        ? 'car'
        : /flete|env[ií]o|correo/i.test(c)
          ? 'truck'
          : /etiqu|embal/i.test(c)
            ? 'tag'
            : /m[eé]nsul|estante|soporte/i.test(c)
              ? 'shelf'
              : /pintur/i.test(c)
                ? 'paint'
                : /gas|agua|internet|servicio/i.test(c)
                  ? 'sparkle'
                  : /mercad|compra|insumo/i.test(c)
                    ? 'box'
                    : 'receipt';

const PERIOD_NAME: Record<PeriodKind, string> = { dia: 'Diario', quincena: 'Quincenal', mes: 'Mensual' };

/** Panel de gastos por día, quincena o mes. Cada gasto se cuenta una sola vez (igual que Estadísticas). */
export default function ExpensesPanel() {
  const [params, setParams] = useSearchParams();
  const money = useMoney();
  const kind = (params.get('periodo') as PeriodKind) || 'mes';
  const anchor = params.get('fecha') || todayIso();
  const period = useMemo(() => periodOf(kind, anchor), [kind, anchor]);
  const data = useLiveQuery(async () => ({ expenses: await db.expenses.toArray(), overheads: await db.overheads.filter((o) => o.active).toArray() }), []);
  const set = (patch: Record<string, string>) => {
    const n = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) if (v) n.set(k, v);
    else n.delete(k);
    setParams(n, { replace: true });
  };

  const view = useMemo(() => {
    if (!data) return null;
    const list = data.expenses.filter((e) => e.status !== 'void' && e.date >= period.from && e.date <= period.to).sort((a, b) => b.date.localeCompare(a.date));
    const ledger = expenseLedger(data.expenses, data.overheads, period.from, period.to);
    const byCat = new Map<string, { total: string; items: Expense[] }>();
    for (const e of list) {
      const k = e.category || 'Sin categoría';
      const cur = byCat.get(k) ?? { total: '0', items: [] };
      byCat.set(k, { total: toDec(D(cur.total).plus(D(e.amount))), items: [...cur.items, e] });
    }
    const recorded = toDec(sum(list.map((e) => e.amount)));
    const cats = [...byCat.entries()].sort((a, b) => D(b[1].total).cmp(D(a[1].total)));
    const days = elapsedDays(period, todayIso()) || period.days;
    return { list, ledger, cats, recorded, overhead: toDec(ledger.overhead), total: toDec(ledger.total), daily: toDec(round(D(ledger.total).div(days), 0)), days };
  }, [data, period]);

  const top = view?.cats[0];
  const topPct = top && view && D(view.total).gt(0) ? D(top[1].total).div(D(view.total)).times(100).round(0).toString() : null;

  return (
    <>
      <PageHeader
        title="Panel de Gastos"
        subtitle={
          <>
            Controlá los gastos del local y del negocio. <InternalLabel text="Interno" />
          </>
        }
        actions={
          <Link className="btn btn-icon btn-ghost head-icon" to="/estadisticas" aria-label="Ver estadísticas">
            <Icon name="barsUp" />
          </Link>
        }
      />
      <div className="exp-tabs">
        <Segmented<PeriodKind>
          hideLegend
          legend="Período"
          value={kind}
          onChange={(v) => set({ periodo: v === 'mes' ? '' : v })}
          options={[
            { value: 'dia', label: 'Diario', icon: 'calendar' },
            { value: 'quincena', label: 'Quincenal', icon: 'calendar' },
            { value: 'mes', label: 'Mensual', icon: 'calendar' },
          ]}
        />
      </div>
      {view && (
        <>
          <section className="kpis kpis-3 exp-kpis" aria-label="Resumen de gastos">
            <div className="card kpi">
              <Icon name="coins" className="exp-kpi-icon" />
              <div className="label">Gasto del período</div>
              <div className="value num" data-testid="exp-total">
                {money(view.total)}
              </div>
            </div>
            <div className="card kpi">
              <Icon name="barsUp" className="exp-kpi-icon" />
              <div className="label">Promedio</div>
              <div className="value num" data-testid="exp-daily">
                {money(view.daily)}
                <span className="exp-per">/día</span>
              </div>
            </div>
            <div className="card kpi">
              <Icon name="pie" className="exp-kpi-icon" />
              <div className="label">Categoría principal</div>
              <div className="value value-text">
                {top ? top[0] : '—'}
                {topPct && <span className="exp-pct"> ({topPct} %)</span>}
              </div>
            </div>
          </section>

          <div className="exp-head">
            <h2 id="exp-det">
              Detalle de gastos <span className="muted">– Período: {PERIOD_NAME[kind]}</span>
            </h2>
            <div className="exp-nav">
              <button className="btn btn-icon btn-sm btn-ghost" aria-label="Período anterior" onClick={() => set({ fecha: shiftPeriod(period, -1).from })}>
                <Icon name="back" />
              </button>
              <span className="small" aria-live="polite" data-testid="period-label">
                {period.label}
              </span>
              <button className="btn btn-icon btn-sm btn-ghost" aria-label="Período siguiente" onClick={() => set({ fecha: shiftPeriod(period, 1).from })}>
                <Icon name="back" className="flip" />
              </button>
            </div>
          </div>

          {view.list.length === 0 && D(view.overhead).lte(0) ? (
            <EmptyState icon="wallet" title="Sin gastos en este período" text="Cargá fletes, insumos, servicios o cualquier gasto. Podés asignarlo al costo de tus productos o dejarlo como gasto del negocio." />
          ) : (
            <ul className="list exp-cats" aria-labelledby="exp-det">
              {view.cats.map(([c, v]) => (
                <li key={c}>
                  <details className="exp-cat">
                    <summary>
                      <Icon name={expenseIcon(c)} />
                      <span className="grow">{c}</span>
                      <span className="num">{money(v.total)}</span>
                      <Icon name="back" className="flip exp-chev" />
                    </summary>
                    <ul className="exp-items">
                      {v.items.map((e) => (
                        <li key={e.id}>
                          <Link to={`/costos/gastos/${e.id}`}>
                            <span className="grow">
                              {e.description || e.category}
                              <span className="small muted">
                                {' '}
                                · {new Date(`${e.date}T12:00:00`).toLocaleDateString('es-AR')}
                                {e.status === 'allocated' ? ' · En el costo de productos' : ''}
                              </span>
                            </span>
                            <span className="num">{money(e.amount)}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </details>
                </li>
              ))}
              {D(view.overhead).gt(0) && (
                <li>
                  <Link className="exp-cat-link" to="/gastos-generales">
                    <Icon name="receipt" />
                    <span className="grow">Gastos generales</span>
                    <span className="num">{money(view.overhead)}</span>
                    <Icon name="back" className="flip exp-chev" />
                  </Link>
                </li>
              )}
            </ul>
          )}
          <Link className="btn btn-accent btn-block exp-add" to="/costos/gastos/nuevo">
            <Icon name="plus" />
            Agregar gasto
          </Link>
        </>
      )}
    </>
  );
}
