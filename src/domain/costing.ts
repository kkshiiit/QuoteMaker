/**
 * Costeo real por lotes.
 *
 * Un "lote" es un renglón de una compra (compra + artículo). Su costo total es:
 *   neto del renglón (cantidad × precio − descuento del renglón)
 *   + parte del cargo adicional de la factura (distribuido por valor)
 *   − parte del descuento general de la factura (distribuido por valor)
 *   + gastos asignados al lote (viajes, combustible, embalaje, etc.)
 * y su costo unitario real = costo total / cantidad (escala 4).
 *
 * El costo actual de un producto es el costo unitario real de su lote más reciente.
 * Si el producto no tiene compras, se usa el costo cargado manualmente.
 *
 * Regla contra la doble contabilización: un gasto con estado 'allocated' forma parte
 * del costo de los productos y NO se suma como gasto general. Los gastos generales
 * (alquiler, internet…) viven en otra colección y sólo se prorratean por unidad en la
 * calculadora si la persona usuaria lo habilita explícitamente.
 *
 * La aritmética corre en Rust (crates/qm-core/src/costing.rs). Acá quedan la API para la interfaz,
 * la elección de registros y el calendario de los gastos generales.
 */
import { Decimal } from './decimal';
import { callCore, callJson, core } from '../wasm/core';
import { allocate, type AllocationTarget } from './allocation';
import { type Dec, toDec, UNIT_COST_SCALE } from './money';
import type { Expense, ExpenseAllocation, Overhead, OverheadFrequency, Product, Purchase, PurchaseItem } from './types';

type PurchaseLike = Pick<Purchase, 'items' | 'discount' | 'extraCharges'> &
  Partial<Pick<Purchase, 'id' | 'date' | 'createdAt' | 'currency' | 'exchangeRate' | 'voided'>>;

/** Sólo los campos que intervienen en el costo: nunca adjuntos, notas ni proveedor. */
const itemIn = (it: Partial<PurchaseItem>) => ({
  id: it.id ?? '',
  productId: it.productId ?? '',
  quantity: it.quantity,
  unitPrice: it.unitPrice,
  discount: it.discount,
  unitWeight: it.unitWeight,
  unitVolume: it.unitVolume,
});
const purchaseIn = (p: PurchaseLike) => ({
  id: p.id ?? '',
  date: p.date ?? '',
  createdAt: p.createdAt ?? '',
  currency: p.currency ?? null,
  exchangeRate: p.exchangeRate ?? null,
  items: p.items.map(itemIn),
  discount: p.discount,
  extraCharges: p.extraCharges,
  voided: !!p.voided,
});
const expenseIn = (e: Expense) => ({
  id: e.id,
  date: e.date ?? '',
  category: e.category ?? '',
  amount: e.amount,
  status: e.status,
  allocations: (e.allocations ?? []).map((a) => ({
    lotKey: a.lotKey,
    amount: a.amount,
  })),
});

type RawLot = { [K in keyof Lot]: string };
const toLot = (r: RawLot): Lot => ({
  lotKey: r.lotKey,
  purchaseId: r.purchaseId,
  itemId: r.itemId,
  productId: r.productId,
  date: r.date,
  createdAt: r.createdAt,
  quantity: new Decimal(r.quantity),
  net: new Decimal(r.net),
  value: new Decimal(r.value),
  weight: new Decimal(r.weight),
  volume: new Decimal(r.volume),
  invoiceAdjustment: new Decimal(r.invoiceAdjustment),
});

export interface Lot {
  lotKey: string;
  purchaseId: string;
  itemId: string;
  productId: string;
  date: string;
  createdAt: string;
  quantity: Decimal;
  net: Decimal; // neto del renglón
  value: Decimal; // base "valor de compra"
  weight: Decimal;
  volume: Decimal;
  invoiceAdjustment: Decimal; // cargos − descuento general prorrateados
}

export const lotKeyOf = (purchaseId: string, itemId: string) => `${purchaseId}:${itemId}`;

export function itemNet(item: PurchaseItem): Decimal {
  return purchaseTotals({ items: [item], discount: '0', extraCharges: '0' }).itemsNet;
}

export function purchaseTotals(p: Pick<Purchase, 'items' | 'discount' | 'extraCharges'>) {
  const r = callJson<{ itemsNet: string; total: string }>(core.purchaseTotalsJson, purchaseIn(p));
  return { itemsNet: new Decimal(r.itemsNet), total: new Decimal(r.total) };
}

export function validatePurchase(
  p: Pick<Purchase, 'items' | 'discount' | 'extraCharges' | 'date'> & Partial<Pick<Purchase, 'currency' | 'exchangeRate'>>,
  baseCurrency?: string,
): string[] {
  return callJson<string[]>(core.validatePurchaseJson, {
    purchase: purchaseIn(p),
    baseCurrency: baseCurrency ?? null,
  });
}

/** Tipo de cambio de la compra a la moneda del negocio (1 si es la misma moneda). */
export function purchaseRate(p: Pick<Purchase, 'exchangeRate'>): Decimal {
  return new Decimal(callCore(core.purchaseRate, p.exchangeRate ?? undefined));
}

export function lotsOfPurchase(p: Purchase): Lot[] {
  return callJson<RawLot[]>(core.lotsOfPurchaseJson, purchaseIn(p)).map(toLot);
}

export function allLots(purchases: Purchase[]): Lot[] {
  return callJson<Array<{ lot: RawLot }>>(core.lotCostsJson, {
    purchases: purchases.map(purchaseIn),
    expenses: [],
  }).map((c) => toLot(c.lot));
}

const lotOrder = (a: Lot, b: Lot) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date));

export function latestLotByProduct(lots: Lot[]): Map<string, Lot> {
  const m = new Map<string, Lot>();
  for (const lot of [...lots].sort(lotOrder)) m.set(lot.productId, lot);
  return m;
}

/** Calcula las asignaciones de un gasto. No modifica nada: devuelve el desglose para previsualizar. */
export function computeExpenseAllocations(
  expense: Pick<Expense, 'amount' | 'target' | 'purchaseId' | 'productIds' | 'method' | 'manualValues'>,
  purchases: Purchase[],
  productNames: Map<string, string> = new Map(),
): { ok: true; allocations: ExpenseAllocation[] } | { ok: false; error: string } {
  if (expense.target === 'unassigned') return { ok: true, allocations: [] };
  let lots: Lot[];
  if (expense.target === 'purchase') {
    const p = purchases.find((x) => x.id === expense.purchaseId);
    if (!p)
      return {
        ok: false,
        error: 'Elegí la compra a la que corresponde el gasto.',
      };
    if (p.voided) return { ok: false, error: 'La compra elegida está anulada.' };
    lots = lotsOfPurchase(p);
  } else {
    if (expense.productIds.length === 0) return { ok: false, error: 'Elegí al menos un producto.' };
    const latest = latestLotByProduct(allLots(purchases));
    lots = [];
    for (const pid of expense.productIds) {
      const lot = latest.get(pid);
      if (!lot) {
        return {
          ok: false,
          error: `"${productNames.get(pid) ?? 'Producto'}" no tiene compras registradas. Registrá una compra para poder asignarle gastos.`,
        };
      }
      lots.push(lot);
    }
  }
  const targets: AllocationTarget[] = lots.map((l) => {
    const basis = {
      units: l.quantity,
      value: l.value,
      weight: l.weight,
      volume: l.volume,
      percent: null,
      amount: null,
    }[expense.method];
    return {
      key: l.lotKey,
      basis: basis ? basis.toString() : undefined,
      percent: expense.method === 'percent' ? (expense.manualValues[l.lotKey] ?? '0') : undefined,
      amount: expense.method === 'amount' ? (expense.manualValues[l.lotKey] ?? '0') : undefined,
    };
  });
  const r = allocate(expense.amount, expense.method, targets);
  if (!r.ok) return r;
  return {
    ok: true,
    allocations: r.shares.map((s) => {
      const lot = lots.find((l) => l.lotKey === s.key)!;
      return {
        lotKey: lot.lotKey,
        purchaseId: lot.purchaseId,
        itemId: lot.itemId,
        productId: lot.productId,
        amount: s.amount,
      };
    }),
  };
}

export interface LotCost {
  lot: Lot;
  expenses: Array<{ expenseId: string; category: string; amount: Decimal }>;
  expensesTotal: Decimal;
  total: Decimal;
  unitCost: Decimal;
  /** Costo unitario de compra sin gastos (escala 4); vacío si la cantidad no es positiva. */
  purchaseUnitCost: Dec;
  /** Gastos asignados por unidad (escala 4); vacío si la cantidad no es positiva. */
  allocatedPerUnit: Dec;
}

export function lotCosts(purchases: Purchase[], expenses: Expense[]): Map<string, LotCost> {
  type Raw = {
    lot: RawLot;
    expenses: Array<{ expenseId: string; category: string; amount: string }>;
    expensesTotal: string;
    total: string;
    unitCost: string;
    purchaseUnitCost: Dec;
    allocatedPerUnit: Dec;
  };
  const raw = callJson<Raw[]>(core.lotCostsJson, {
    purchases: purchases.map(purchaseIn),
    expenses: expenses.map(expenseIn),
  });
  const res = new Map<string, LotCost>();
  for (const r of raw) {
    res.set(r.lot.lotKey, {
      lot: toLot(r.lot),
      expenses: r.expenses.map((e) => ({ ...e, amount: new Decimal(e.amount) })),
      expensesTotal: new Decimal(r.expensesTotal),
      total: new Decimal(r.total),
      unitCost: new Decimal(r.unitCost),
      purchaseUnitCost: r.purchaseUnitCost,
      allocatedPerUnit: r.allocatedPerUnit,
    });
  }
  return res;
}

/** Gastos asignados cuyos lotes ya no existen (compra anulada/editada). Se informan para reasignar. */
export function orphanExpenses(purchases: Purchase[], expenses: Expense[]): Expense[] {
  const keys = new Set(allLots(purchases).map((l) => l.lotKey));
  return expenses.filter((e) => e.status === 'allocated' && e.allocations.some((a) => !keys.has(a.lotKey)));
}

export interface ProductCost {
  unitCost: Dec | null;
  source: 'purchase' | 'manual' | null;
  lotKey: string | null;
  purchaseUnitCost: Dec | null; // sin gastos
  allocatedPerUnit: Dec | null; // gastos asignados por unidad
  date: string | null;
}

export function productCost(product: Pick<Product, 'id' | 'manualCost'>, costs: Map<string, LotCost>): ProductCost {
  let latest: LotCost | null = null;
  for (const lc of costs.values()) {
    if (lc.lot.productId !== product.id) continue;
    if (!latest || lotOrder(latest.lot, lc.lot) < 0) latest = lc;
  }
  if (latest && latest.lot.quantity.gt(0)) {
    return {
      unitCost: toDec(latest.unitCost, UNIT_COST_SCALE),
      source: 'purchase',
      lotKey: latest.lot.lotKey,
      purchaseUnitCost: latest.purchaseUnitCost,
      allocatedPerUnit: latest.allocatedPerUnit,
      date: latest.lot.date,
    };
  }
  if (product.manualCost !== null && product.manualCost !== '') {
    return {
      unitCost: toDec(product.manualCost, UNIT_COST_SCALE),
      source: 'manual',
      lotKey: null,
      purchaseUnitCost: null,
      allocatedPerUnit: null,
      date: null,
    };
  }
  return {
    unitCost: null,
    source: null,
    lotKey: null,
    purchaseUnitCost: null,
    allocatedPerUnit: null,
    date: null,
  };
}

// ---------------- Gastos generales ----------------

export function overheadMonthlyEquivalent(o: Pick<Overhead, 'amount' | 'frequency'>): Decimal {
  return new Decimal(callCore(core.overheadMonthlyEquivalentJson, JSON.stringify({ amount: o.amount, frequency: o.frequency })));
}

const MONTH_STEP: Partial<Record<OverheadFrequency, number>> = {
  monthly: 1,
  quarterly: 3,
  yearly: 12,
};

/**
 * k-ésima ocurrencia contada desde el inicio, con el día limitado al último del mes
 * (un gasto del 31/01 vence el 28 o 29/02, el 31/03, el 30/04…).
 */
export function nthOccurrence(start: Date, f: OverheadFrequency, k: number): Date {
  if (f === 'weekly') return new Date(start.getTime() + k * 7 * 86400000);
  const step = MONTH_STEP[f] ?? 1;
  const totalMonths = start.getUTCMonth() + k * step;
  const y = start.getUTCFullYear() + Math.floor(totalMonths / 12);
  const m = ((totalMonths % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(start.getUTCDate(), lastDay)));
}

/** Cantidad de ocurrencias de un gasto general dentro de [from, to] (fechas YYYY-MM-DD inclusive). */
export function overheadOccurrences(o: Pick<Overhead, 'frequency' | 'startDate' | 'endDate' | 'active'>, from: string, to: string): number {
  if (!o.active) return 0;
  const start = new Date(`${o.startDate}T00:00:00Z`);
  const end = new Date(`${o.endDate && o.endDate < to ? o.endDate : to}T00:00:00Z`);
  const fromD = new Date(`${from}T00:00:00Z`);
  if (o.frequency === 'once') return start >= fromD && start <= end ? 1 : 0;
  let count = 0;
  for (let k = 0; k < 5000; k++) {
    const cur = nthOccurrence(start, o.frequency, k);
    if (cur > end) break;
    if (cur >= fromD) count++;
  }
  return count;
}

export function overheadPerUnit(overheads: Overhead[], estimatedMonthlyUnits: Dec): Decimal | null {
  const r = callCore(
    core.overheadPerUnitJson,
    JSON.stringify({
      overheads: overheads.map((o) => ({
        amount: o.amount,
        frequency: o.frequency,
        active: !!o.active,
        includeInUnitCost: !!o.includeInUnitCost,
      })),
      estimatedMonthlyUnits: estimatedMonthlyUnits ?? null,
    }),
  );
  return r === undefined || r === null ? null : new Decimal(r);
}

export interface ExpenseLedger {
  allocatedToCost: Decimal; // ya incluido en el costo de productos
  unassigned: Decimal; // pendiente de decidir
  overhead: Decimal; // gastos generales del período
  total: Decimal; // cada gasto contado UNA sola vez
  voided: Decimal; // informativo, no suma
}

export function expenseLedger(expenses: Expense[], overheads: Overhead[], from: string, to: string): ExpenseLedger {
  const r = callJson<{ [K in keyof ExpenseLedger]: string }>(core.expenseLedgerJson, {
    expenses: expenses.map(expenseIn),
    overheads: overheads.map((o) => ({
      amount: o.amount,
      frequency: o.frequency,
      occurrences: overheadOccurrences(o, from, to),
    })),
    from,
    to,
  });
  return {
    allocatedToCost: new Decimal(r.allocatedToCost),
    unassigned: new Decimal(r.unassigned),
    overhead: new Decimal(r.overhead),
    voided: new Decimal(r.voided),
    total: new Decimal(r.total),
  };
}
