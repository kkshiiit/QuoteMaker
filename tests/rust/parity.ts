/**
 * Utilidades compartidas por las pruebas de paridad Rust ↔ TS (docs/RUST.md).
 */
import Big from 'big.js';
import { expect } from 'vitest';
import { Decimal } from '../../src/domain/decimal';

/** Generador determinístico (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gen(seed: number) {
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
export function norm(v: unknown): unknown {
  // big.js (referencia TS) y Decimal (núcleo Rust) se comparan por su texto.
  if (v instanceof Big || v instanceof Decimal) return `Big(${v.toString()})`;
  if (v instanceof Map) return [...v.entries()].map(([k, x]) => [k, norm(x)]);
  if (Array.isArray(v)) return v.map(norm);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, norm(x)]));
  return v;
}

/** Corre las dos implementaciones; si una lanza, la otra también tiene que lanzar. */
export function same(label: string, ts: () => unknown, rs: () => unknown) {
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
