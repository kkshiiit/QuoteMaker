import { Icon } from '../components/Icon';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../../data/db';
import { saveProduct } from '../../data/services';
import { overheadPerUnit } from '../../domain/costing';
import { D, type Dec, toDec } from '../../domain/money';
import { analyzePrice, applyRounding, buildScenarios, ROUNDING_LABELS, solvePrice, type PriceAnalysis, type RoundingRule } from '../../domain/pricing';
import { DecimalField, InternalLabel, SelectField, TextField, useToast } from '../components/ui';
import { productColors } from '../components/Catalog';
import { Swatch } from '../components/StockPanel';
import { pct, useMoney, useSettings } from '../hooks';

/** Gastos generales del período ÷ unidades estimadas del mismo período (por unidad da lo mismo en los tres). */
const PERIODS = ['Mensual', 'Quincenal', 'Diario'] as const;

const REASON = {
  denominator: 'Cargos porcentuales + margen suman 100 % o más: no existe un precio que lo logre. Bajá el margen o los cargos.',
  'negative-cost': 'El costo no puede ser negativo.',
  'invalid-margin': 'El margen y los cargos deben ser positivos.',
} as const;

/** El costo real puede tener hasta 4 decimales: en el campo se muestra con 2. */
const costOf = (c: Dec | null): Dec | '' => (c ? toDec(D(c).round(2), 2) : '');

export default function Calculator() {
  const settings = useSettings();
  const money = useMoney();
  const toast = useToast();
  const [params] = useSearchParams();
  const products = useLiveQuery(() => db.products.filter((p) => !p.archived).toArray(), []);
  const overheads = useLiveQuery(() => db.overheads.toArray(), []);
  const [productId, setProductId] = useState(params.get('producto') ?? '');
  const [cost, setCost] = useState<Dec | ''>('');
  const [fixed, setFixed] = useState<Dec | ''>('');
  const [pctCharges, setPctCharges] = useState<Dec | ''>('');
  const [margin, setMargin] = useState<Dec | ''>('');
  const [tax, setTax] = useState<Dec | ''>('');
  const [qty, setQty] = useState<Dec | ''>('1');
  const [discount, setDiscount] = useState<Dec | ''>('');
  const [current, setCurrent] = useState<Dec | ''>('');
  const [rounding, setRounding] = useState<RoundingRule>(settings.rounding);
  const [period, setPeriod] = useState<string>('');
  const [init, setInit] = useState(false);
  const [notes, setNotes] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (init || !products) return;
    setFixed(settings.defaultFixedPerUnit === '0' ? '' : settings.defaultFixedPerUnit);
    setPctCharges(settings.defaultPctCharges === '0' ? '' : settings.defaultPctCharges);
    setMargin(settings.defaultTargetMarginPct);
    setTax(settings.defaultTaxPct === '0' ? '' : settings.defaultTaxPct);
    setRounding(settings.rounding);
    const p = products.find((x) => x.id === productId);
    if (p) {
      setCost(costOf(p.currentCost));
      if (p.targetMarginPct) setMargin(p.targetMarginPct);
      setCurrent(p.manualPrice ?? '');
      setNotes(p.internalNotes ?? '');
    }
    setInit(true);
  }, [init, products, productId, settings]);

  const overheadUnit = useMemo(() => (overheads ? overheadPerUnit(overheads, settings.estimatedMonthlyUnits) : null), [overheads, settings.estimatedMonthlyUnits]);
  const fixedTotal = D(fixed || '0');

  const result = useMemo(() => {
    if (cost === '') return null;
    const solved = solvePrice({ unitCost: cost, fixedPerUnit: fixedTotal, pctCharges: pctCharges || '0', targetMarginPct: margin || '0' });
    const breakEven = solvePrice({ unitCost: cost, fixedPerUnit: fixedTotal, pctCharges: pctCharges || '0', targetMarginPct: '0' });
    const recommended = solved.ok ? applyRounding(solved.price, rounding) : null;
    const base = { unitCost: cost, fixedPerUnit: toDec(fixedTotal, 4), pctCharges: pctCharges || '0', taxPct: tax || '0', quantity: qty || '1', discountPct: discount || '0' };
    const atRec: PriceAnalysis | null = recommended ? analyzePrice({ ...base, price: recommended.toFixed(2) }) : null;
    const atCurrent: PriceAnalysis | null = current ? analyzePrice({ ...base, price: current }) : null;
    const margins = Array.from(new Set(['20', '30', '40', '50', margin || '0'])).sort((a, b) => D(a).cmp(D(b)));
    const scenarios = buildScenarios({ unitCost: cost, fixedPerUnit: toDec(fixedTotal, 4), pctCharges: pctCharges || '0', margins, rounding, quantity: qty || '1' });
    return { solved, breakEven, recommended, atRec, atCurrent, scenarios };
  }, [cost, fixedTotal, pctCharges, margin, rounding, tax, qty, discount, current]);

  const product = products?.find((p) => p.id === productId);
  const colors = product ? productColors(product) : [];

  const saveProductPrice = async () => {
    if (!result?.recommended) return;
    const price = result.recommended.toFixed(2);
    if (product) {
      await saveProduct({ ...product, manualPrice: price, targetMarginPct: margin || null, internalNotes: notes.trim() ? notes : product.internalNotes });
      setCurrent(price);
      toast(`Precio de ${product.name} actualizado`);
      return;
    }
    const q = new URLSearchParams({ precio: price });
    if (cost) q.set('costo', String(cost));
    if (margin) q.set('margen', String(margin));
    if (notes.trim()) q.set('notas', notes.trim());
    navigate(`/productos/nuevo?${q.toString()}`);
  };

  return (
    <div className="grid grid-main-aside calc">
      <div className="stack">
        <section className="card calc-product" aria-labelledby="calc-in">
          <div className="calc-product-head">
            {product?.image ? (
              <img className="calc-thumb" src={product.image} alt="" width={64} height={64} />
            ) : (
              <span className="calc-thumb" aria-hidden="true">
                <Icon name="tag" />
              </span>
            )}
            <div className="grow">
              <h2 id="calc-in">{product ? product.name : 'Producto nuevo'}</h2>
              <p className="small muted">{product ? 'Calculá el precio de venta de este producto.' : 'Crear producto y calcular precio de venta.'}</p>
            </div>
            <InternalLabel text="Interno" />
          </div>
          <SelectField<string>
            label="Producto"
            value={productId}
            onChange={(v) => {
              setProductId(v);
              const p = products?.find((x) => x.id === v);
              if (p) {
                setCost(costOf(p.currentCost));
                setMargin(p.targetMarginPct ?? settings.defaultTargetMarginPct);
                setCurrent(p.manualPrice ?? '');
                setNotes(p.internalNotes ?? '');
              } else setNotes('');
            }}
            options={[{ value: '', label: 'Producto nuevo (cálculo libre)' }, ...(products ?? []).map((p) => ({ value: p.id, label: p.name }))]}
          />
        </section>

        <section className="card calc-inputs" aria-label="Variables del cálculo">
          <div className="form-grid calc-row3">
            <SelectField<string>
              label="Período de gastos"
              value={period}
              onChange={(v) => {
                setPeriod(v);
                if (v && overheadUnit) setFixed(toDec(D(overheadUnit).round(0), 2));
              }}
              options={[{ value: '', label: 'Sin gastos' }, ...PERIODS.map((p) => ({ value: p, label: p }))]}
            />
            <DecimalField label="Costo del producto" prefix="$" value={cost} onChange={setCost} />
            <DecimalField label="Gastos asignados" prefix="$" value={fixed} onChange={setFixed} />
            <DecimalField className="span-all" label="Margen deseado" suffix="%" value={margin} onChange={setMargin} />
          </div>
          <p className="small muted calc-note">
            Al elegir un período, los gastos generales se reparten entre las unidades que estimás vender{overheadUnit ? '' : ' (configuralo en Ajustes)'}. El margen es sobre el precio de venta.
          </p>
          <details className="calc-more">
            <summary>Más opciones</summary>
            <div className="form-grid cols-2">
              <DecimalField label="Cargos % sobre el precio" suffix="%" value={pctCharges} onChange={setPctCharges} hint="Comisiones de cobro o de plataforma." />
              <DecimalField label="Impuesto para el cliente" suffix="%" value={tax} onChange={setTax} />
              <DecimalField label="Descuento a aplicar" suffix="%" value={discount} onChange={setDiscount} />
              <DecimalField label="Cantidad" value={qty} onChange={setQty} />
              <DecimalField label="Precio actual" prefix="$" value={current} onChange={setCurrent} hint="Para comparar con el recomendado." />
              <SelectField<RoundingRule>
                label="Redondeo"
                value={rounding}
                onChange={setRounding}
                options={(Object.keys(ROUNDING_LABELS) as RoundingRule[]).map((r) => ({ value: r, label: ROUNDING_LABELS[r] }))}
              />
            </div>
          </details>
        </section>
      </div>

      <aside className="stack" aria-label="Resultados">
        <section className="card calc-result" aria-live="polite">
          {!result ? (
            <p className="muted">Ingresá el costo del producto para calcular.</p>
          ) : !result.solved.ok ? (
            <p className="danger-text">{REASON[result.solved.reason]}</p>
          ) : (
            <div className="calc-result-grid">
              <div className="calc-rec">
                <h2>
                  <Icon name="tag" /> Precio recomendado:
                </h2>
                <p className="num price-big">{money(result.recommended)}</p>
              </div>
              <dl className="calc-break">
                {period && (
                  <>
                    <dt>Período:</dt>
                    <dd>{period}</dd>
                  </>
                )}
                <dt>Costo producto:</dt>
                <dd className="num">{money(cost || '0')}</dd>
                <dt>Gastos asignados:</dt>
                <dd className="num">{money(fixedTotal)}</dd>
                <dt>Margen sugerido:</dt>
                <dd className="num">{margin || 0} %</dd>
              </dl>
            </div>
          )}
          {result?.solved.ok && (
            <p className="small muted calc-formula">
              Sin redondeo: {money(result.solved.price)} · Con impuesto: {result.atRec ? money(result.atRec.priceWithTax) : '—'}
              {result.breakEven.ok && (
                <>
                  {' '}
                  · Precio mínimo: <strong className="num">{money(result.breakEven.price)}</strong>
                </>
              )}
            </p>
          )}
        </section>
        <p className="calc-hint">
          <Icon name="sparkle" />
          La sugerencia usa tu costo, tus gastos asignados y el margen que elegís para ayudarte a mantener ganancia.
        </p>
        {product && colors.length > 0 && (
          <section className="calc-colors" aria-labelledby="calc-col">
            <div className="row-between">
              <h3 id="calc-col">Colores del producto</h3>
              <Link className="small" to={`/productos/${product.id}#sec-stock`}>
                Editar colores <Icon name="edit" />
              </Link>
            </div>
            <ul className="calc-swatches">
              {colors.map((c) => (
                <li key={c.id}>
                  <Swatch hex={c.hex} size={30} />
                  <span>{c.name}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <TextField label="Notas del producto" multiline value={notes} onChange={setNotes} placeholder="Ej.: vela aromática de soja, 250 g. Variedades: vainilla, lavanda, floral." hint="Notas internas: nunca aparecen en documentos." />
        <button type="button" className="btn btn-primary btn-block calc-save" disabled={!result?.recommended} onClick={() => void saveProductPrice()}>
          <Icon name="checkCircle" />
          {product ? 'Guardar precio en el producto' : 'Guardar Producto'}
        </button>
        {result && (result.atRec || result.atCurrent) && (
          <section className="card">
            <h2>Comparación</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Indicador</th>
                    {result.atCurrent && <th className="num">Actual</th>}
                    {result.atRec && <th className="num">Recomendado</th>}
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      ['Precio neto', (a: PriceAnalysis) => money(a.netPrice)],
                      ['Ganancia c/u', (a: PriceAnalysis) => money(a.unitProfit)],
                      [`Ganancia × ${qty || 1}`, (a: PriceAnalysis) => money(a.totalProfit)],
                      ['Margen bruto', (a: PriceAnalysis) => pct(a.grossMarginPct)],
                      ['Margen tras cargos', (a: PriceAnalysis) => pct(a.netMarginPct)],
                      ['Markup', (a: PriceAnalysis) => pct(a.markupPct)],
                    ] as const
                  ).map(([label, fn]) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      {result.atCurrent && <td className={`num ${result.atCurrent.isLoss && label.startsWith('Ganancia') ? 'danger-text' : ''}`}>{fn(result.atCurrent)}</td>}
                      {result.atRec && <td className="num">{fn(result.atRec)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {result.atCurrent?.isLoss && <p className="danger-text small" style={{ marginTop: 8 }}>El precio actual genera pérdida.</p>}
          </section>
        )}
        {result?.solved.ok && (
          <section className="card">
            <h2>Escenarios</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Margen</th>
                    <th className="num">Precio</th>
                    <th className="num">Markup</th>
                    <th className="num">Ganancia c/u</th>
                  </tr>
                </thead>
                <tbody>
                  {result.scenarios.map((s) => (
                    <tr key={s.targetMarginPct}>
                      <td>{s.targetMarginPct} %</td>
                      <td className="num">{s.rounded ? money(s.rounded) : 'Imposible'}</td>
                      <td className="num">{s.analysis ? pct(s.analysis.markupPct) : '—'}</td>
                      <td className="num">{s.analysis ? money(s.analysis.unitProfit) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </aside>
    </div>
  );
}
