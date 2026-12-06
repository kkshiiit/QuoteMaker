/**
 * Ventas: historial de lo efectivamente vendido, por canal (presencial en el local u online)
 * y por cliente. Los importes usan las mismas reglas decimales que los presupuestos
 * (renglón con descuento %, descuento general %, impuesto %, envío cobrado). Por defecto el
 * impuesto es 0: el precio cargado es el precio final cobrado.
 *
 * La ganancia es INTERNA (usa el costo unitario congelado al registrar la venta).
 *
 * La aritmética corre en Rust (crates/qm-core/src/sales.rs): al núcleo sólo viajan importes,
 * estado, canal y cliente; nunca notas ni datos de entrega más allá de lo que se valida.
 */
import { callJson, core } from '../wasm/core';
import type { Dec } from './money';
import { commercialFromCore, type QuoteCommercialTotals, type RawCommercial } from './quote';
import type { OrderStatus, Sale, SaleChannel } from './types';

export interface SaleTotals {
  commercial: QuoteCommercialTotals;
  total: Dec;
  /** INTERNO */
  cost: Dec;
  /** INTERNO: base sin impuesto ni envío − costo de mercadería. */
  profit: Dec;
}

const numbers = (it: Sale['items'][number]) => ({ quantity: it.quantity, unitPrice: it.unitPrice, discountPct: it.discountPct, unitCost: it.unitCost });

function saleIn(s: Pick<Sale, 'items' | 'globalDiscountPct' | 'shippingCharged' | 'taxPct'>) {
  return { items: s.items.map(numbers), globalDiscountPct: s.globalDiscountPct, shippingCharged: s.shippingCharged, taxPct: s.taxPct };
}

export function computeSaleTotals(sale: Pick<Sale, 'items' | 'globalDiscountPct' | 'shippingCharged' | 'taxPct'>): SaleTotals {
  const raw = callJson<Omit<SaleTotals, 'commercial'> & { commercial: RawCommercial }>(core.saleTotalsJson, saleIn(sale));
  return { ...raw, commercial: commercialFromCore(sale.items, raw.commercial) };
}

/** Estado efectivo (registros viejos sin `status` = entregado; `cancelled` manda). */
export function saleStatus(s: Pick<Sale, 'status' | 'cancelled'>): OrderStatus {
  if (s.cancelled) return 'cancelado';
  return s.status ?? 'entregado';
}

/** ¿Suma en el historial de ventas? Borradores y cancelados no. */
export const saleCounts = (s: Pick<Sale, 'status' | 'cancelled'>) => {
  const st = saleStatus(s);
  return st === 'confirmado' || st === 'entregado';
};

export interface SalePaymentInfo {
  paid: Dec;
  balance: Dec;
  fullyPaid: boolean;
}

/** Cobrado y saldo. Sin lista de pagos = cobrada en su totalidad. */
export function salePayments(s: Pick<Sale, 'payments'>, total: Dec): SalePaymentInfo {
  return callJson<SalePaymentInfo>(core.salePaymentsJson, { payments: s.payments ? s.payments.map((p) => ({ amount: p.amount })) : null, total });
}

export function validateSale(s: Sale): string[] {
  return callJson<string[]>(core.validateSaleJson, {
    date: s.date,
    items: s.items.map((it) => ({ description: it.description, quantity: it.quantity, unitPrice: it.unitPrice, discountPct: it.discountPct })),
    globalDiscountPct: s.globalDiscountPct,
    shippingCharged: s.shippingCharged,
    taxPct: s.taxPct,
    channel: s.channel,
    platform: s.platform,
    payments: s.payments?.map((p) => ({ amount: p.amount, date: p.date })),
    delivery: s.delivery && { mode: s.delivery.mode, address: s.delivery.address, internalCost: s.delivery.internalCost },
  });
}

export interface SalesSummary {
  count: number;
  total: Dec;
  profit: Dec; // INTERNO
  byChannel: Record<SaleChannel, { count: number; total: Dec }>;
  byPlatform: Array<{ platform: string; count: number; total: Dec }>;
  byCustomer: Array<{ key: string; name: string; count: number; total: Dec }>;
}

/** Resume ventas confirmadas o entregadas (sin borradores ni cancelaciones). `byCustomer` agrupa por cliente registrado o por nombre libre. */
export function summarizeSales(sales: Sale[]): SalesSummary {
  return callJson<SalesSummary>(
    core.summarizeSalesJson,
    sales.map((s) => ({ ...saleIn(s), status: s.status, cancelled: s.cancelled, channel: s.channel, platform: s.platform, customerId: s.customerId, customerName: s.customerName })),
  );
}

export function formatSaleNumber(prefix: string, n: number) {
  return `${prefix}${String(n).padStart(5, '0')}`;
}
