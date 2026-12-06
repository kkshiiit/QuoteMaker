/**
 * Cálculos de presupuestos.
 *
 * Comercial (lo que ve el cliente):
 *   subtotal renglón = round2(cantidad × precio)
 *   descuento renglón = round2(subtotal renglón × desc% / 100)
 *   subtotal = Σ (subtotal renglón − descuento renglón)
 *   descuento general = round2(subtotal × descGeneral% / 100)
 *   base imponible = subtotal − descuento general
 *   impuesto = round2(base imponible × impuesto% / 100)
 *   total = base imponible + impuesto + envío cobrado
 * El envío cobrado no lleva impuesto (documentado en docs/USER_GUIDE.md).
 *
 * Interno (QuoteInternalCalculation, NUNCA sale del dispositivo hacia documentos):
 *   costo mercadería = Σ round2(cantidad × costo unitario congelado)
 *   ganancia = base imponible + envío cobrado − costo mercadería − costo de envío
 *
 * El cálculo corre en Rust (crates/qm-core/src/quote.rs). Al núcleo sólo viajan los números de
 * cada renglón; descripciones y textos se completan acá. Lo que no es aritmética (versión
 * efectiva, transiciones de estado, fechas) sigue en TypeScript.
 */
import { Decimal } from './decimal';
import { callJson, core } from '../wasm/core';
import type { Dec } from './money';
import type { Quote, QuoteItem, QuoteStatus } from './types';

export interface CommercialLine {
  id: string;
  description: string;
  unit: string;
  quantity: Dec;
  unitPrice: Dec;
  discountPct: Dec;
  gross: Dec;
  discount: Dec;
  net: Dec;
}

export interface QuoteCommercialTotals {
  lines: CommercialLine[];
  subtotal: Dec;
  lineDiscounts: Dec;
  globalDiscount: Dec;
  taxableBase: Dec;
  tax: Dec;
  shipping: Dec;
  total: Dec;
}

export interface QuoteInternalCalculation {
  goodsCost: Dec;
  shippingCost: Dec;
  revenueNet: Dec; // base imponible + envío cobrado (sin impuesto)
  profit: Dec;
  marginPct: Decimal | null;
  markupPct: Decimal | null;
  lines: Array<{ id: string; cost: Dec; revenue: Dec; profit: Dec; marginPct: Decimal | null; belowCost: boolean }>;
  hasMissingCosts: boolean;
}

type ItemLike = Pick<QuoteItem, 'id' | 'description' | 'unit' | 'quantity' | 'unitPrice' | 'discountPct'>;

type Numbers = { quantity: Dec; unitPrice?: Dec; discountPct?: Dec; unitCost?: Dec };
/** Sólo los números del renglón cruzan al núcleo (nunca descripciones ni notas). */
const numbers = (it: Numbers) => ({ quantity: it.quantity, unitPrice: it.unitPrice, discountPct: it.discountPct, unitCost: it.unitCost });

export type RawCommercial = Omit<QuoteCommercialTotals, 'lines'> & { lines: Array<Pick<CommercialLine, 'unitPrice' | 'gross' | 'discount' | 'net'>> };
type RawInternal = Omit<QuoteInternalCalculation, 'marginPct' | 'markupPct' | 'lines'> & {
  marginPct: string | null;
  markupPct: string | null;
  lines: Array<{ cost: Dec; revenue: Dec; profit: Dec; marginPct: string | null; belowCost: boolean }>;
};

const bigOrNull = (v: string | null) => (v === null ? null : new Decimal(v));

/** Completa los totales del núcleo con los textos de cada renglón (también lo usan las ventas). */
export function commercialFromCore(items: ItemLike[], raw: RawCommercial): QuoteCommercialTotals {
  return {
    ...raw,
    lines: raw.lines.map((l, i) => {
      const it = items[i]!;
      return { id: it.id, description: it.description, unit: it.unit, quantity: it.quantity, unitPrice: l.unitPrice, discountPct: it.discountPct || '0', gross: l.gross, discount: l.discount, net: l.net };
    }),
  };
}

function internalFromCore(items: Pick<QuoteItem, 'id'>[], raw: RawInternal): QuoteInternalCalculation {
  return {
    ...raw,
    marginPct: bigOrNull(raw.marginPct),
    markupPct: bigOrNull(raw.markupPct),
    lines: raw.lines.map((l, i) => ({ id: items[i]!.id, ...l, marginPct: bigOrNull(l.marginPct) })),
  };
}

export function computeCommercialTotals(input: {
  items: ItemLike[];
  globalDiscountPct: Dec;
  taxPct: Dec;
  shippingCharged: Dec;
}): QuoteCommercialTotals {
  const raw = callJson<RawCommercial>(core.commercialTotalsJson, {
    items: input.items.map(numbers),
    globalDiscountPct: input.globalDiscountPct,
    taxPct: input.taxPct,
    shippingCharged: input.shippingCharged,
  });
  return commercialFromCore(input.items, raw);
}

export function computeInternal(
  input: { items: QuoteItem[]; shippingCost: Dec; globalDiscountPct: Dec },
  totals: QuoteCommercialTotals,
): QuoteInternalCalculation {
  const raw = callJson<RawInternal>(core.quoteInternalJson, {
    quote: { items: input.items.map(numbers), shippingCost: input.shippingCost, globalDiscountPct: input.globalDiscountPct },
    totals: { nets: totals.lines.map((l) => l.net), taxableBase: totals.taxableBase, shipping: totals.shipping },
  });
  return internalFromCore(input.items, raw);
}

/** Devuelve la versión efectiva del presupuesto: la congelada si existe, si no la editable. */
export function effectiveQuote(q: Quote) {
  if (q.frozen) {
    return {
      items: q.frozen.items,
      globalDiscountPct: q.frozen.globalDiscountPct,
      taxPct: q.frozen.taxPct,
      shippingCharged: q.frozen.shippingCharged,
      shippingCost: q.frozen.shippingCost,
      conditions: q.frozen.conditions,
      commercialNotes: q.frozen.commercialNotes,
      issueDate: q.frozen.issueDate,
      validUntil: q.frozen.validUntil,
      customer: q.frozen.customer,
    };
  }
  return {
    items: q.items,
    globalDiscountPct: q.globalDiscountPct,
    taxPct: q.taxPct,
    shippingCharged: q.shippingCharged,
    shippingCost: q.shippingCost,
    conditions: q.conditions,
    commercialNotes: q.commercialNotes,
    issueDate: q.issueDate,
    validUntil: q.validUntil,
    customer: q.customerSnapshot,
  };
}

export function quoteTotals(q: Quote) {
  const e = effectiveQuote(q);
  const raw = callJson<{ totals: RawCommercial; internal: RawInternal }>(core.quoteTotalsJson, {
    items: e.items.map(numbers),
    globalDiscountPct: e.globalDiscountPct,
    taxPct: e.taxPct,
    shippingCharged: e.shippingCharged,
    shippingCost: e.shippingCost,
  });
  return { totals: commercialFromCore(e.items, raw.totals), internal: internalFromCore(e.items, raw.internal) };
}

export function validateQuote(q: Pick<Quote, 'items' | 'globalDiscountPct' | 'taxPct' | 'shippingCharged' | 'issueDate' | 'validUntil'>): string[] {
  return callJson<string[]>(core.validateQuoteJson, {
    items: q.items.map((it) => ({ description: it.description, quantity: it.quantity, unitPrice: it.unitPrice, discountPct: it.discountPct })),
    globalDiscountPct: q.globalDiscountPct,
    taxPct: q.taxPct,
    shippingCharged: q.shippingCharged,
    issueDate: q.issueDate,
    validUntil: q.validUntil,
  });
}

/** Transiciones manuales permitidas. Ningún estado cambia automáticamente. */
export const ALLOWED_TRANSITIONS: Record<QuoteStatus, QuoteStatus[]> = {
  draft: ['sent', 'cancelled'],
  sent: ['accepted', 'rejected', 'expired', 'cancelled'],
  accepted: ['sent', 'cancelled'],
  rejected: ['sent'],
  expired: ['sent', 'cancelled'],
  cancelled: [],
};

export function formatQuoteNumber(prefix: string, n: number): string {
  return `${prefix}${String(n).padStart(5, '0')}`;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isPastValidity(q: Pick<Quote, 'validUntil' | 'status'>, today: string): boolean {
  return q.status === 'sent' && !!q.validUntil && q.validUntil < today;
}
