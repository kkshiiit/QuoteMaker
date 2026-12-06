/**
 * Distribución de gastos entre lotes/productos.
 *
 * Se usa el método del "mayor resto" a nivel centavo: cada destino recibe su parte
 * truncada al centavo y los centavos residuales se asignan a los destinos con mayor
 * fracción descartada (desempate estable por orden de entrada). Así la suma de las
 * partes es SIEMPRE exactamente igual al importe del gasto.
 *
 * El cálculo corre en Rust (crates/qm-core/src/allocation.rs); este archivo conserva la API.
 */
import { Decimal } from './decimal';
import { callJson, core } from '../wasm/core';
import type { Dec } from './money';

export type AllocationMethod = 'units' | 'value' | 'weight' | 'volume' | 'percent' | 'amount';

export const ALLOCATION_METHOD_LABELS: Record<AllocationMethod, string> = {
  units: 'Por cantidad de unidades',
  value: 'Por valor de compra',
  weight: 'Por peso',
  volume: 'Por volumen',
  percent: 'Por porcentaje manual',
  amount: 'Por importe manual',
};

export const ALLOCATION_METHOD_HELP: Record<AllocationMethod, string> = {
  units: 'Cada artículo recibe una parte proporcional a la cantidad de unidades compradas.',
  value: 'Los artículos más caros (precio × cantidad) absorben una parte mayor del gasto.',
  weight: 'Proporcional al peso total de cada artículo (peso unitario × cantidad).',
  volume: 'Proporcional al volumen total de cada artículo (volumen unitario × cantidad).',
  percent: 'Indicás el porcentaje de cada artículo. Los porcentajes deben sumar 100 %.',
  amount: 'Indicás el importe exacto de cada artículo. Deben sumar el total del gasto.',
};

export interface AllocationTarget {
  key: string;
  /** Base de distribución: unidades, valor, peso o volumen totales del destino. */
  basis?: Dec;
  /** Para método 'percent'. */
  percent?: Dec;
  /** Para método 'amount'. */
  amount?: Dec;
}

export type AllocationResult = { ok: true; shares: Array<{ key: string; amount: Dec }> } | { ok: false; error: string };

export function largestRemainder(total: Decimal, weights: Decimal[]): Decimal[] {
  return callJson<string[]>(core.largestRemainderJson, { total, weights }).map((v) => new Decimal(v));
}

export function allocate(totalAmount: Dec, method: AllocationMethod, targets: AllocationTarget[]): AllocationResult {
  const r = callJson<{ ok: true; value: Array<{ key: string; amount: Dec }> } | { ok: false; error: string }>(core.allocateJson, {
    total: totalAmount ?? '',
    method,
    targets,
  });
  return r.ok ? { ok: true, shares: r.value } : r;
}
