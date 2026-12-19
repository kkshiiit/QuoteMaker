// @vitest-environment node
/**
 * Paso 4 de docs/RUST.md: presupuestos, ventas, stock, envíos y períodos en Rust tienen que dar
 * exactamente lo mismo que la implementación TypeScript anterior (copiada en tests/rust/reference/).
 * Entradas aleatorias reproducibles (semilla fija); se compara el resultado completo, texto por texto,
 * y si una implementación lanza un error la otra también tiene que lanzarlo.
 */
import { describe, it } from 'vitest';
import * as rsPeriods from '../../src/domain/periods';
import * as rsQuote from '../../src/domain/quote';
import * as rsSales from '../../src/domain/sales';
import * as rsShip from '../../src/domain/shipping';
import * as rsStock from '../../src/domain/stock';
import type { Product, Quote, Sale, StockMove } from '../../src/domain/types';
import { gen, same } from './parity';
import * as tsPeriods from './reference/periods';
import * as tsQuote from './reference/quote';
import * as tsSales from './reference/sales';
import * as tsShip from './reference/shipping';
import * as tsStock from './reference/stock';

type G = ReturnType<typeof gen>;

const TEXTS = ['Mesa', '  ', '', ' ﻿', 'Silla roble', '　x　', '\u0085'];
const NAMES = ['Ana', ' ana ', 'ÁNGEL', 'ángel', '', '  ', 'ΟΔΥΣΣΕΑΣ', 'Consumidor final', 'İrem'];
const STATUSES = ['borrador', 'confirmado', 'entregado', 'cancelado', undefined, null, ''] as const;
const PLATFORMS = ['Instagram', 'WhatsApp', '', ' ', 'TikTok'];

/** Porcentaje: casi siempre 0–100, a veces fuera de rango, vacío o ausente. */
const pctOf = (g: G) => g.pick([g.amount(2), g.amount(1), '0', '', undefined, '100', '101', '-5', '33.3333'] as const);
const date = (g: G) =>
  g.r() < 0.1
    ? g.pick(['', '2026-1-05', '2026/01/05', '26-01-05'])
    : `${1990 + g.int(60)}-${String(1 + g.int(12)).padStart(2, '0')}-${String(1 + g.int(28)).padStart(2, '0')}`;

function item(g: G, i: number) {
  return {
    id: `it${i}`,
    description: g.pick(TEXTS),
    unit: 'u',
    quantity: g.pick([g.amount(3), g.amount(2), '1', '0', '', '-2']),
    unitPrice: g.r() < 0.1 ? g.signed(5) : g.amount(6),
    discountPct: pctOf(g),
    unitCost: g.pick([g.amount(5), g.amount(3), '', '0', undefined, null]),
  };
}

function quote(g: G): Quote {
  const fields = () => ({
    items: Array.from({ length: g.int(6) }, (_, i) => item(g, i)),
    globalDiscountPct: pctOf(g),
    taxPct: g.pick([g.amount(2), '21', '10.5', '', '0', '-1']),
    shippingCharged: g.r() < 0.1 ? '-10' : g.amount(4),
    shippingCost: g.amount(4),
    issueDate: date(g),
    validUntil: g.r() < 0.3 ? '' : date(g),
  });
  const base = fields();
  const frozen = g.r() < 0.3 ? { ...fields(), conditions: '', commercialNotes: '', customer: null } : undefined;
  return { ...base, frozen, customerSnapshot: null, conditions: '', commercialNotes: '', status: 'draft' } as unknown as Quote;
}

function sale(g: G): Sale {
  const items = Array.from({ length: g.int(5) }, (_, i) => ({
    ...item(g, i),
    productId: g.pick(['p1', 'p2', 'p3', '', undefined]),
    variantId: g.pick(['', 'a', 'b', undefined]),
  }));
  const payments = g.r() < 0.3 ? undefined : Array.from({ length: g.int(4) }, () => ({ amount: g.r() < 0.1 ? g.signed(3) : g.amount(4), date: date(g) }));
  const delivery = g.r() < 0.5 ? undefined : { mode: g.pick(['envio', 'retiro']), address: g.pick(TEXTS), internalCost: g.r() < 0.1 ? '-1' : g.amount(3) };
  return {
    date: date(g),
    items,
    globalDiscountPct: pctOf(g),
    shippingCharged: g.r() < 0.05 ? '-3' : g.amount(4),
    taxPct: pctOf(g),
    status: g.pick(STATUSES),
    cancelled: g.r() < 0.15,
    channel: g.r() < 0.02 ? 'feria' : g.pick(['presencial', 'online']),
    platform: g.pick(PLATFORMS),
    customerId: g.r() < 0.3 ? g.pick(['c1', 'c2', '']) : undefined,
    customerName: g.pick(NAMES),
    payments,
    delivery,
  } as unknown as Sale;
}

const moves = (g: G, n: number): StockMove[] =>
  Array.from({ length: n }, () => ({
    productId: g.pick(['p1', 'p2', 'p3']),
    variantId: g.pick(['', 'a', 'b', 'c']),
    qty: g.signed(3),
  })) as unknown as StockMove[];

// Miles de casos por prueba: en los runners de GitHub cada una tarda de 2 a 5 s, pegada al tope
// de 5 s de Vitest, y fallaba sola cuando el runner venía lento. Es trabajo de CPU, no una espera.
describe('paso 4: Rust idéntico a la implementación TS anterior', { timeout: 30_000 }, () => {
  it('presupuestos (totales comerciales, internos, efectivos y validación): 4.000 casos', () => {
    const g = gen(41);
    for (let i = 0; i < 4000; i++) {
      const q = quote(g);
      same(
        `quoteTotals #${i}`,
        () => tsQuote.quoteTotals(q),
        () => rsQuote.quoteTotals(q),
      );
      same(
        `validateQuote #${i}`,
        () => tsQuote.validateQuote(q),
        () => rsQuote.validateQuote(q),
      );
      const totals = tsQuote.computeCommercialTotals(q);
      same(
        `computeCommercialTotals #${i}`,
        () => totals,
        () => rsQuote.computeCommercialTotals(q),
      );
      same(
        `computeInternal #${i}`,
        () => tsQuote.computeInternal(q, totals),
        () => rsQuote.computeInternal(q, totals),
      );
    }
  });

  it('ventas (totales, pagos, validación y resumen por canal/cliente): 3.000 casos', () => {
    const g = gen(42);
    for (let i = 0; i < 3000; i++) {
      const s = sale(g);
      same(
        `computeSaleTotals #${i}`,
        () => tsSales.computeSaleTotals(s),
        () => rsSales.computeSaleTotals(s),
      );
      const total = g.r() < 0.5 ? g.amount(5) || '0' : g.signed(4);
      same(
        `salePayments #${i}`,
        () => tsSales.salePayments(s, total),
        () => rsSales.salePayments(s, total),
      );
      same(
        `validateSale #${i}`,
        () => tsSales.validateSale(s),
        () => rsSales.validateSale(s),
      );
      if (i % 5 === 0) {
        const batch = Array.from({ length: g.int(25) }, () => sale(g));
        same(
          `summarizeSales #${i}`,
          () => tsSales.summarizeSales(batch),
          () => rsSales.summarizeSales(batch),
        );
      }
    }
  });

  it('stock (saldos, stock por producto, ajustes, descuentos por venta y faltantes): 3.000 casos', () => {
    const g = gen(43);
    const tracked = (id: string) => id !== 'p3';
    for (let i = 0; i < 3000; i++) {
      const mv = moves(g, g.int(30));
      same(
        `stockBalances #${i}`,
        () => tsStock.stockBalances(mv),
        () => rsStock.stockBalances(mv),
      );
      const balances = tsStock.stockBalances(mv);
      const variants = ['a', 'b', 'c'].filter(() => g.r() < 0.5).map((id) => ({ id, color: g.pick(['Rojo', '', ' ']), size: g.pick(['M', '']) }));
      const p = {
        id: g.pick(['p1', 'p2', 'p3', 'p4']),
        variants: g.r() < 0.2 ? undefined : variants,
        lowStockAt: g.pick(['', undefined, null, '0', '2', '5.5', '-1']),
      } as unknown as Product;
      same(
        `productStock #${i}`,
        () => tsStock.productStock(p, balances),
        () => rsStock.productStock(p, balances),
      );
      const a = g.signed(3);
      const b = g.signed(3);
      same(
        `adjustmentDelta #${i}`,
        () => tsStock.adjustmentDelta(a, b),
        () => rsStock.adjustmentDelta(a, b),
      );
      same(
        `toQty #${i}`,
        () => tsStock.toQty(a),
        () => rsStock.toQty(a),
      );
      const s = sale(g);
      const existing = moves(g, g.int(6));
      same(
        `saleStockDeltas #${i}`,
        () => tsStock.saleStockDeltas(s, existing, tracked),
        () => rsStock.saleStockDeltas(s, existing, tracked),
      );
      const taken = tsStock.stockBalances(moves(g, g.int(4)));
      same(
        `stockShortages #${i}`,
        () => tsStock.stockShortages(s, balances, taken, tracked),
        () => rsStock.stockShortages(s, balances, taken, tracked),
      );
    }
  });

  it('envíos: 5.000 casos', () => {
    const g = gen(44);
    const MODES = ['auto', 'moto', 'bici', 'transporte', 'pie'] as const;
    for (let i = 0; i < 5000; i++) {
      const input = {
        mode: g.pick(MODES),
        distanceKm: g.amount(3),
        roundTrip: g.r() < 0.5,
        tickets: g.pick(['1', '2', '', g.amount(1)]),
        waitMinutes: g.amount(2),
        extras: g.amount(4),
        speedKmh: g.pick([undefined, '', '0', g.amount(2)]),
      };
      const d = {
        fuelPrice: g.amount(4),
        carConsumption: g.amount(2),
        motoConsumption: g.amount(1),
        fare: g.amount(3),
        hourValue: g.amount(5),
        markupPct: g.amount(2),
        roundTo: g.pick(['100', '50', '0', '', '0.1', g.amount(3)]),
      };
      same(
        `estimateShipping #${i}`,
        () => tsShip.estimateShipping(input, d),
        () => rsShip.estimateShipping(input, d),
      );
    }
  });

  it('períodos (día, quincena, mes; anterior/siguiente; días transcurridos): 5.000 casos', () => {
    const g = gen(45);
    const KINDS = ['dia', 'quincena', 'mes'] as const;
    for (let i = 0; i < 5000; i++) {
      const y = 1900 + g.int(300);
      const d = `${y}-${String(1 + g.int(12)).padStart(2, '0')}-${String(1 + g.int(31)).padStart(2, '0')}`;
      const kind = g.pick(KINDS);
      same(
        `periodOf #${i}`,
        () => tsPeriods.periodOf(kind, d),
        () => rsPeriods.periodOf(kind, d),
      );
      let ts = tsPeriods.periodOf(kind, d);
      let rs = rsPeriods.periodOf(kind, d);
      for (let k = 0; k < 3; k++) {
        const dir = g.r() < 0.5 ? -1 : 1;
        same(
          `shiftPeriod #${i}.${k}`,
          () => tsPeriods.shiftPeriod(ts, dir),
          () => rsPeriods.shiftPeriod(rs, dir),
        );
        ts = tsPeriods.shiftPeriod(ts, dir);
        rs = rsPeriods.shiftPeriod(rs, dir);
      }
      const today = `${y + g.int(3) - 1}-${String(1 + g.int(12)).padStart(2, '0')}-${String(1 + g.int(28)).padStart(2, '0')}`;
      same(
        `elapsedDays #${i}`,
        () => tsPeriods.elapsedDays(ts, today),
        () => rsPeriods.elapsedDays(rs, today),
      );
    }
  });
});
