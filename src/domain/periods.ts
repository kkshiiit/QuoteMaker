/**
 * Períodos del panel de gastos. Quincena = del 1 al 15 y del 16 al último día del mes
 * (períodos calendario, no móviles). Fechas en YYYY-MM-DD, sin zonas horarias.
 */
import { callCore, callJson, core } from '../wasm/core';

export type PeriodKind = 'dia' | 'quincena' | 'mes';

export interface Period {
  kind: PeriodKind;
  from: string;
  to: string;
  days: number;
  label: string;
}

/** Calendario en Rust (crates/qm-core/src/periods.rs). */
export function periodOf(kind: PeriodKind, date: string): Period {
  return callJson<Period>(core.periodOfJson, { kind, date });
}

/** Período anterior (-1) o siguiente (+1). */
export function shiftPeriod(p: Period, dir: -1 | 1): Period {
  return callJson<Period>(core.shiftPeriodJson, { period: p, dir });
}

/** Días transcurridos del período hasta `today` (para el promedio diario de un período en curso). */
export function elapsedDays(p: Period, today: string): number {
  return callCore(core.elapsedDaysJson, JSON.stringify({ period: p, today }));
}
