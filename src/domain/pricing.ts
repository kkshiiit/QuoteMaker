/**
 * Calculadora de costos y precios.
 *
 * Fórmulas (todas con aritmética decimal):
 *   Markup (%)  = (precio − costo) / costo × 100
 *   Margen (%)  = (precio − costo) / precio × 100
 *   Precio con margen simple            = costo / (1 − margen)
 *   Precio con cargos % sobre el precio  = (costo + fijos por unidad) / (1 − cargos% − margen)
 *   Punto de equilibrio                  = (costo + fijos por unidad) / (1 − cargos%)
 *
 * Margen y markup NO son sinónimos: 50 % de markup equivale a 33,3 % de margen.
 *
 * El cálculo corre en Rust (crates/qm-core/src/pricing.rs); este archivo conserva la API y
 * convierte los importes a `Big` para la interfaz.
 */
import Big from 'big.js';
import { callCore, callJson, core } from '../wasm/core';
import { type Dec, roundMoney, toDec } from './money';

const big = (v: string) => new Big(v);
const bigOrNull = (v: string | null | undefined) => (v === null || v === undefined ? null : new Big(v));
/** Texto decimal para el núcleo (los `Big` se serializan solos con `toJSON`). */
const str = (v: Dec | Big) => (typeof v === 'string' ? v : v.toString());

export function markupPct(price: Dec | Big, cost: Dec | Big): Big | null {
  return bigOrNull(callCore(core.markupPct, str(price), str(cost)));
}

export function marginPct(price: Dec | Big, cost: Dec | Big): Big | null {
  return bigOrNull(callCore(core.marginPct, str(price), str(cost)));
}

export type PriceSolveResult = { ok: true; price: Big } | { ok: false; reason: 'denominator' | 'negative-cost' | 'invalid-margin' };

/**
 * Resuelve el precio que logra `targetMarginPct` sobre el precio final, considerando cargos
 * porcentuales que se cobran sobre el precio (comisiones de pago, marketplace, etc.).
 */
export function solvePrice(params: { unitCost: Dec | Big; fixedPerUnit?: Dec | Big; pctCharges?: Dec | Big; targetMarginPct?: Dec | Big }): PriceSolveResult {
  return toSolveResult(callJson<RawSolve>(core.solvePriceJson, params));
}

type RawSolve = { ok: true; price: string } | { ok: false; reason: 'denominator' | 'negative-cost' | 'invalid-margin' };
const toSolveResult = (r: RawSolve): PriceSolveResult => (r.ok ? { ok: true, price: big(r.price) } : r);

export const priceForSimpleMargin = (unitCost: Dec | Big, targetMarginPct: Dec | Big) => solvePrice({ unitCost, targetMarginPct });

export const breakEvenPrice = (unitCost: Dec | Big, fixedPerUnit: Dec | Big = '0', pctCharges: Dec | Big = '0') =>
  solvePrice({ unitCost, fixedPerUnit, pctCharges, targetMarginPct: '0' });

export type RoundingRule = 'none' | 'cent10' | 'unit' | 'ten' | 'hundred' | 'thousand' | 'end99';

export const ROUNDING_LABELS: Record<RoundingRule, string> = {
  none: 'Sin redondeo (centavos)',
  cent10: 'Hacia arriba a 0,10',
  unit: 'Hacia arriba a 1',
  ten: 'Hacia arriba a 10',
  hundred: 'Hacia arriba a 100',
  thousand: 'Hacia arriba a 1.000',
  end99: 'Terminado en ,99',
};

/** Redondeo comercial de precios: siempre hacia arriba para no perder margen. */
export function applyRounding(price: Dec | Big, rule: RoundingRule): Big {
  return big(callJson<string>(core.applyRoundingJson, { price, rule }));
}

export interface PriceAnalysisInput {
  unitCost: Dec; // costo unitario real (compra + gastos asignados)
  price: Dec; // precio de venta neto (sin impuestos)
  quantity?: Dec;
  fixedPerUnit?: Dec; // comisiones fijas, envío no cobrado, embalaje, gastos generales por unidad
  pctCharges?: Dec; // comisiones/cargos % sobre el precio
  taxPct?: Dec; // impuesto que se suma al precio para el cliente
  discountPct?: Dec; // descuento comercial sobre el precio
}

export interface PriceAnalysis {
  netPrice: Big; // precio luego del descuento
  priceWithTax: Big;
  variableCostsPerUnit: Big; // cargos % + fijos
  unitProfit: Big;
  totalProfit: Big;
  grossMarginPct: Big | null; // (precio − costo) / precio
  netMarginPct: Big | null; // después de costos variables
  markupPct: Big | null;
  breakEven: PriceSolveResult;
  isLoss: boolean;
}

type RawAnalysis = {
  [K in keyof PriceAnalysis]: K extends 'breakEven' ? RawSolve : K extends 'isLoss' ? boolean : string | null;
};

const toAnalysis = (r: RawAnalysis): PriceAnalysis => ({
  netPrice: big(r.netPrice!),
  priceWithTax: big(r.priceWithTax!),
  variableCostsPerUnit: big(r.variableCostsPerUnit!),
  unitProfit: big(r.unitProfit!),
  totalProfit: big(r.totalProfit!),
  grossMarginPct: bigOrNull(r.grossMarginPct),
  netMarginPct: bigOrNull(r.netMarginPct),
  markupPct: bigOrNull(r.markupPct),
  breakEven: toSolveResult(r.breakEven),
  isLoss: r.isLoss,
});

export function analyzePrice(input: PriceAnalysisInput): PriceAnalysis {
  return toAnalysis(callJson<RawAnalysis>(core.analyzePriceJson, input));
}

export interface Scenario {
  label: string;
  targetMarginPct: Dec;
  result: PriceSolveResult;
  rounded: Big | null;
  analysis: PriceAnalysis | null;
}

export function buildScenarios(params: {
  unitCost: Dec;
  fixedPerUnit?: Dec;
  pctCharges?: Dec;
  margins: Dec[];
  rounding: RoundingRule;
  quantity?: Dec;
}): Scenario[] {
  type Raw = {
    label: string;
    targetMarginPct: Dec;
    result: RawSolve;
    rounded: string | null;
    analysis: RawAnalysis | null;
  };
  return callJson<Raw[]>(core.buildScenariosJson, params).map((s) => ({
    label: s.label,
    targetMarginPct: s.targetMarginPct,
    result: toSolveResult(s.result),
    rounded: bigOrNull(s.rounded),
    analysis: s.analysis ? toAnalysis(s.analysis) : null,
  }));
}

export const moneyStr = (b: Big) => toDec(roundMoney(b));
