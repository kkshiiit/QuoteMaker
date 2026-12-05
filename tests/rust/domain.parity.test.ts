// @vitest-environment node
/**
 * Paso 3 de docs/RUST.md: prorrateo, costeo y precios en Rust tienen que dar exactamente lo mismo
 * que la implementación TypeScript anterior (copiada en tests/rust/reference/).
 * Entradas aleatorias reproducibles (semilla fija); se compara el resultado completo, texto por texto.
 */
import Big from 'big.js';
import { describe, expect, it } from 'vitest';
import * as rsAlloc from '../../src/domain/allocation';
import * as rsCost from '../../src/domain/costing';
import * as rsPrice from '../../src/domain/pricing';
import type { Expense, Overhead, OverheadFrequency, Purchase } from '../../src/domain/types';
import * as tsAlloc from './reference/allocation';
import * as tsCost from './reference/costing';
import * as tsPrice from './reference/pricing';

/** Generador determinístico (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gen(seed: number) {
  const r = rng(seed);
  const int = (n: number) => Math.floor(r() * n);
  const pick = <T>(xs: readonly T[]): T => xs[int(xs.length)]!;
  const digits = (n: number) => Array.from({ length: n }, () => String(int(10))).join('');
  /** Importe positivo con 0–4 decimales (a veces 0, a veces vacío). */
  const amount = (max = 6): string => {
    const k = int(20);
    if (k === 0) return '0';
    if (k === 1) return '';
    const frac = digits(int(5));
    return String(int(10 ** (1 + int(max)))) + (frac ? '.' + frac : '');
  };
  const signed = (max = 4) => (r() < 0.15 ? '-' : '') + (amount(max) || '0');
  return { r, int, pick, amount, signed };
}

/** Big → texto y Map → lista, para comparar con `toEqual` sin depender de la clase. */
function norm(v: unknown): unknown {
  if (v instanceof Big) return `Big(${v.toString()})`;
  if (v instanceof Map) return [...v.entries()].map(([k, x]) => [k, norm(x)]);
  if (Array.isArray(v)) return v.map(norm);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, norm(x)]));
  return v;
}

/** Corre las dos implementaciones; si una lanza, la otra también tiene que lanzar. */
function same(label: string, ts: () => unknown, rs: () => unknown) {
  let a: unknown;
  let b: unknown;
  try {
    a = norm(ts());
  } catch {
    a = 'LANZA';
  }
  try {
    b = norm(rs());
  } catch {
    b = 'LANZA';
  }
  expect(b, label).toEqual(a);
}

const METHODS = ['units', 'value', 'weight', 'volume', 'percent', 'amount'] as const;
const RULES = ['none', 'cent10', 'unit', 'ten', 'hundred', 'thousand', 'end99'] as const;
const FREQS: OverheadFrequency[] = ['once', 'weekly', 'monthly', 'quarterly', 'yearly'];

describe('paso 3: Rust idéntico a la implementación TS anterior', () => {
  it('prorrateo (allocate y mayor resto): 5.000 casos', () => {
    const g = gen(31);
    for (let i = 0; i < 5000; i++) {
      const method = g.pick(METHODS);
      const n = 1 + g.int(6);
      const targets = Array.from({ length: n }, (_, k) => ({
        key: g.r() < 0.03 ? 'k0' : `k${k}`,
        basis: g.r() < 0.1 ? undefined : g.signed(),
        percent: g.r() < 0.5 ? String(Math.floor(100 / n)) : g.signed(2),
        amount: g.signed(3),
      }));
      const total = g.r() < 0.05 ? 'x' : g.signed();
      same(
        `allocate(${total}, ${method}, ${JSON.stringify(targets)})`,
        () => tsAlloc.allocate(total, method, targets),
        () => rsAlloc.allocate(total, method, targets),
      );
      const weights = targets.map((t) => new Big(t.basis || '0'));
      same(
        `largestRemainder(${total})`,
        () => tsAlloc.largestRemainder(new Big(total === 'x' ? '1' : total), weights),
        () => rsAlloc.largestRemainder(new Big(total === 'x' ? '1' : total), weights),
      );
    }
  });

  it('precios (margen, markup, precio objetivo, redondeo, análisis, escenarios): 5.000 casos', () => {
    const g = gen(47);
    for (let i = 0; i < 5000; i++) {
      const cost = g.signed();
      const price = g.signed();
      same(
        `markupPct(${price}, ${cost})`,
        () => tsPrice.markupPct(price || '0', cost || '0'),
        () => rsPrice.markupPct(price || '0', cost || '0'),
      );
      same(
        `marginPct(${price}, ${cost})`,
        () => tsPrice.marginPct(price || '0', cost || '0'),
        () => rsPrice.marginPct(price || '0', cost || '0'),
      );
      const params = {
        unitCost: cost,
        fixedPerUnit: g.r() < 0.3 ? undefined : g.amount(3),
        pctCharges: g.r() < 0.3 ? undefined : g.signed(1),
        targetMarginPct: g.r() < 0.2 ? undefined : g.signed(1),
      };
      same(
        `solvePrice(${JSON.stringify(params)})`,
        () => tsPrice.solvePrice(params),
        () => rsPrice.solvePrice(params),
      );
      const rule = g.pick(RULES);
      same(
        `applyRounding(${price}, ${rule})`,
        () => tsPrice.applyRounding(price || '0', rule),
        () => rsPrice.applyRounding(price || '0', rule),
      );
      const input = {
        unitCost: cost,
        price,
        quantity: g.r() < 0.4 ? undefined : g.amount(2),
        fixedPerUnit: g.r() < 0.4 ? undefined : g.amount(3),
        pctCharges: g.r() < 0.4 ? undefined : g.amount(1),
        taxPct: g.r() < 0.4 ? undefined : g.amount(1),
        discountPct: g.r() < 0.4 ? undefined : g.amount(1),
      };
      same(
        `analyzePrice(${JSON.stringify(input)})`,
        () => tsPrice.analyzePrice(input),
        () => rsPrice.analyzePrice(input),
      );
      if (i % 5 === 0) {
        const sp = {
          unitCost: cost,
          fixedPerUnit: input.fixedPerUnit,
          pctCharges: input.pctCharges,
          margins: Array.from({ length: 1 + g.int(4) }, () => g.amount(1) || '0'),
          rounding: rule,
          quantity: input.quantity,
        };
        same(
          `buildScenarios(${JSON.stringify(sp)})`,
          () => tsPrice.buildScenarios(sp),
          () => rsPrice.buildScenarios(sp),
        );
      }
    }
  });

  it('costeo por lotes, costo de producto, gastos y gastos generales: 400 negocios', () => {
    const g = gen(59);
    const products = ['p1', 'p2', 'p3', 'p4', 'p5'];
    for (let b = 0; b < 400; b++) {
      const purchases: Purchase[] = Array.from({ length: 1 + g.int(6) }, (_, pi) => {
        const day = String(1 + g.int(28)).padStart(2, '0');
        return {
          id: `c${pi}`,
          date: `2026-0${1 + g.int(9)}-${day}`,
          createdAt: `2026-01-01T00:00:0${g.int(10)}Z`,
          updatedAt: '',
          deletedAt: null,
          supplierId: null,
          reference: '',
          currency: g.pick(['ARS', 'ARS', 'USD']),
          exchangeRate: g.pick([undefined, '', '1', '1015.5', '0', '-2']),
          items: Array.from({ length: 1 + g.int(4) }, (_, ii) => ({
            id: `i${ii}`,
            productId: g.pick(products),
            quantity: g.amount(2),
            unitPrice: g.amount(4),
            discount: g.r() < 0.7 ? '' : g.amount(2),
            unitWeight: g.amount(1),
            unitVolume: g.r() < 0.5 ? '' : g.amount(1),
          })),
          discount: g.r() < 0.5 ? '0' : g.amount(3),
          extraCharges: g.r() < 0.5 ? '0' : g.amount(3),
          notes: '',
          attachment: null,
          voided: g.r() < 0.1,
        } as unknown as Purchase;
      });
      // Gastos con asignaciones reales (calculadas por la referencia) más algunas huérfanas.
      const expenses: Expense[] = Array.from({ length: g.int(5) }, (_, ei) => {
        const method = g.pick(METHODS);
        const target = g.pick(['unassigned', 'purchase', 'products'] as const);
        const base = {
          amount: g.amount(4) || '1',
          target,
          purchaseId: g.pick(purchases).id,
          productIds: products.filter(() => g.r() < 0.4),
          method,
          manualValues: {} as Record<string, string>,
        };
        const alloc = tsCost.computeExpenseAllocations(base, purchases);
        const allocations = alloc.ok ? alloc.allocations : [];
        if (g.r() < 0.1)
          allocations.push({
            lotKey: 'zz:zz',
            purchaseId: 'zz',
            itemId: 'zz',
            productId: 'p1',
            amount: '5',
          });
        return {
          ...base,
          id: `e${ei}`,
          date: `2026-0${1 + g.int(9)}-1${g.int(10)}`,
          category: 'Flete',
          description: '',
          allocations,
          status: allocations.length ? g.pick(['allocated', 'allocated', 'void'] as const) : 'unassigned',
          notes: '',
        } as unknown as Expense;
      });
      const overheads = Array.from({ length: g.int(4) }, () => ({
        amount: g.amount(5) || '0',
        frequency: g.pick(FREQS),
        startDate: `2026-0${1 + g.int(9)}-0${1 + g.int(9)}`,
        endDate: g.r() < 0.7 ? null : '2026-08-31',
        active: g.r() < 0.85,
        includeInUnitCost: g.r() < 0.6,
      })) as unknown as Overhead[];

      const label = `negocio ${b}`;
      for (const p of purchases) {
        same(
          `${label} purchaseTotals`,
          () => tsCost.purchaseTotals(p),
          () => rsCost.purchaseTotals(p),
        );
        same(
          `${label} validatePurchase`,
          () => tsCost.validatePurchase(p, 'ARS'),
          () => rsCost.validatePurchase(p, 'ARS'),
        );
        same(
          `${label} purchaseRate`,
          () => tsCost.purchaseRate(p),
          () => rsCost.purchaseRate(p),
        );
        same(
          `${label} lotsOfPurchase`,
          () => tsCost.lotsOfPurchase(p),
          () => rsCost.lotsOfPurchase(p),
        );
        for (const it of p.items)
          same(
            `${label} itemNet`,
            () => tsCost.itemNet(it),
            () => rsCost.itemNet(it),
          );
      }
      same(
        `${label} allLots`,
        () => tsCost.allLots(purchases),
        () => rsCost.allLots(purchases),
      );
      const tsCosts = tsCost.lotCosts(purchases, expenses);
      const rsCosts = rsCost.lotCosts(purchases, expenses);
      same(
        `${label} lotCosts`,
        () => tsCosts,
        () => new Map([...rsCosts].map(([k, { purchaseUnitCost: _p, allocatedPerUnit: _a, ...rest }]) => [k, rest])),
      );
      for (const id of [...products, 'sin-compras']) {
        const product = { id, manualCost: g.pick([null, '', '12.3456', '7']) };
        same(
          `${label} productCost(${id})`,
          () => tsCost.productCost(product, tsCosts),
          () => rsCost.productCost(product, rsCosts),
        );
      }
      same(
        `${label} expenseLedger`,
        () => tsCost.expenseLedger(expenses, overheads, '2026-03-01', '2026-07-31'),
        () => rsCost.expenseLedger(expenses, overheads, '2026-03-01', '2026-07-31'),
      );
      const units = g.pick(['', '0', '120', '33.5']);
      same(
        `${label} overheadPerUnit(${units})`,
        () => tsCost.overheadPerUnit(overheads, units),
        () => rsCost.overheadPerUnit(overheads, units),
      );
      for (const o of overheads)
        same(
          `${label} overheadMonthlyEquivalent`,
          () => tsCost.overheadMonthlyEquivalent(o),
          () => rsCost.overheadMonthlyEquivalent(o),
        );
    }
  });
});
