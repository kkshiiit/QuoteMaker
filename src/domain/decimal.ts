/**
 * Número decimal exacto (reemplaza a big.js; paso 6 de docs/RUST.md).
 *
 * Inmutable: guarda el valor como texto normalizado y toda la aritmética corre en el núcleo Rust
 * (crates/qm-core/src/money.rs), con la misma precisión y el mismo formato que big.js:
 * división a 30 decimales, redondeo mitad hacia arriba, `toString()` idéntico a `Big#toString()`.
 * Sólo tiene la parte de la API de big.js que usa la app.
 */
import { callCore, core } from '../wasm/core';

export type DecimalLike = Decimal | string | number;

const TRUSTED = Symbol('decimal-normalizado');

/** Texto para el núcleo. Igual que big.js: el texto vacío no es un número. */
function arg(value: DecimalLike): string {
  if (value instanceof Decimal) return value.toString();
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new RangeError('Número no finito');
    return String(value);
  }
  if (value === '') throw new Error('Número inválido: ""');
  return value;
}

const of = (normalized: string) => new Decimal(normalized, TRUSTED);

/** Enteros ya escritos en forma normalizada ("0", "-12"): no hace falta pasar por el núcleo. */
const PLAIN_INT = /^(0|-?[1-9]\d{0,14})$/;

export class Decimal {
  /** Modos de redondeo (los mismos números que big.js). */
  static readonly roundDown = 0;
  static readonly roundHalfUp = 1;
  static readonly roundUp = 3;

  private readonly v: string;

  constructor(value: DecimalLike, trusted?: typeof TRUSTED) {
    if (trusted === TRUSTED || value instanceof Decimal) {
      this.v = value instanceof Decimal ? value.v : (value as string);
      return;
    }
    const text = arg(value);
    this.v = PLAIN_INT.test(text) ? text : callCore(core.decNormalize, text);
  }

  plus(x: DecimalLike): Decimal {
    return of(callCore(core.decAdd, this.v, arg(x)));
  }

  minus(x: DecimalLike): Decimal {
    return of(callCore(core.decSub, this.v, arg(x)));
  }

  times(x: DecimalLike): Decimal {
    return of(callCore(core.decMul, this.v, arg(x)));
  }

  /** Lanza un error si el divisor es cero (igual que big.js). */
  div(x: DecimalLike): Decimal {
    return of(callCore(core.decDiv, this.v, arg(x)));
  }

  cmp(x: DecimalLike): -1 | 0 | 1 {
    return callCore(core.decCmp, this.v, arg(x)) as -1 | 0 | 1;
  }

  eq(x: DecimalLike) {
    return this.cmp(x) === 0;
  }

  gt(x: DecimalLike) {
    return this.cmp(x) > 0;
  }

  gte(x: DecimalLike) {
    return this.cmp(x) >= 0;
  }

  lt(x: DecimalLike) {
    return this.cmp(x) < 0;
  }

  lte(x: DecimalLike) {
    return this.cmp(x) <= 0;
  }

  /** El texto ya está normalizado: el signo se resuelve sin aritmética. */
  abs(): Decimal {
    return this.v.startsWith('-') ? of(this.v.slice(1)) : this;
  }

  neg(): Decimal {
    if (this.v === '0') return this;
    return of(this.v.startsWith('-') ? this.v.slice(1) : `-${this.v}`);
  }

  /** `dp` decimales (por defecto 0) con el modo indicado (por defecto mitad hacia arriba). */
  round(dp = 0, rm: 0 | 1 | 3 = Decimal.roundHalfUp): Decimal {
    return of(callCore(core.decRoundMode, this.v, dp, rm));
  }

  /**
   * Sin exponente; con `dp`, redondea mitad hacia arriba y completa con ceros. Como big.js, un
   * negativo que al redondear queda en cero conserva el signo ("-0.00").
   */
  toFixed(dp?: number): string {
    const out = callCore(core.decToFixed, this.v, dp);
    return this.v.startsWith('-') && !out.startsWith('-') ? `-${out}` : out;
  }

  toString(): string {
    return this.v;
  }

  toJSON(): string {
    return this.v;
  }

  valueOf(): string {
    return this.v;
  }

  toNumber(): number {
    return Number(this.v);
  }
}
