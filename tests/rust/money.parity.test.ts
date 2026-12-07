// @vitest-environment node
/**
 * Paridad entre el dinero en Rust (WebAssembly) y big.js (tests/rust/reference/money.ts, la versión
 * anterior al paso 6), tanto con las funciones del núcleo como con la clase `Decimal` que reemplazó a big.js.
 * 100.000 operaciones con entradas aleatorias reproducibles (semilla fija): el resultado
 * tiene que ser idéntico, texto por texto. Requiere `npm run build:wasm` (lo hace `npm run test:rust`).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Big from 'big.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { Decimal } from '../../src/domain/decimal';
import * as app from '../../src/domain/money';
import { D, parseDecimalInput, pctOf, round, sum, toDec } from './reference/money';
import * as rs from '../../src/wasm/pkg/qm_core.js';

const WASM = fileURLToPath(new URL('../../src/wasm/pkg/qm_core_bg.wasm', import.meta.url));

beforeAll(() => {
  rs.initSync({ module: readFileSync(WASM) });
});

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

function makeGen(seed: number) {
  const r = rng(seed);
  const int = (n: number) => Math.floor(r() * n);
  const digits = (n: number) => Array.from({ length: n }, () => String(int(10))).join('');
  /** Importes con formas variadas: enteros, centavos, costos unitarios, muy grandes, muy chicos, exponentes. */
  const dec = (): string => {
    const kind = int(10);
    const sign = r() < 0.2 ? '-' : '';
    if (kind === 0) return sign + '0';
    if (kind === 1) return `${sign}${digits(1 + int(3))}e${int(2) ? '-' : ''}${int(25)}`;
    if (kind === 2) return `${sign}0.${'0'.repeat(int(8))}${digits(1 + int(4))}`;
    if (kind === 3) return `${sign}${digits(12 + int(10))}.${digits(int(12))}`;
    const intPart = String(int(10 ** (1 + int(7))));
    const frac = digits(int(7));
    return sign + intPart + (frac ? '.' + frac : '');
  };
  /** Texto como lo tipea una persona (es-AR / en-US, con basura ocasional). */
  const typed = (): string => {
    const pieces = ['', '-', '$ ', ' '][int(4)]!;
    const groups = Array.from({ length: 1 + int(3) }, (_, i) => (i === 0 ? String(1 + int(999)) : digits(3)));
    const thou = ['.', ',', ''][int(3)]!;
    const decSep = ['.', ',', ''][int(3)]!;
    const frac = decSep ? decSep + digits(int(4)) : '';
    const junk = r() < 0.05 ? ['a', '..', ',,', '%', '.'][int(5)]! : '';
    return pieces + groups.join(thou) + frac + junk;
  };
  return { r, int, dec, typed };
}

const N = 100_000;

const isValidDecRef = (v: string) => {
  if (v.trim() === '') return false;
  try {
    new Big(v);
    return true;
  } catch {
    return false;
  }
};

describe('dinero: Rust (WASM) idéntico a big.js', () => {
  it(`${N} operaciones aleatorias dan el mismo texto`, () => {
    const g = makeGen(20261205);
    const mismatches: string[] = [];
    const check = (label: string, ts: () => string | number | null, rust: () => string | number | null | undefined) => {
      let a: string | number | null;
      let b: string | number | null | undefined;
      try {
        a = ts();
      } catch {
        a = 'ERROR';
      }
      try {
        b = rust();
      } catch {
        b = 'ERROR';
      }
      if ((b ?? null) !== a && mismatches.length < 20) mismatches.push(`${label}: ts=${String(a)} rust=${String(b)}`);
    };
    for (let i = 0; i < N; i++) {
      const x = g.dec();
      const y = g.dec();
      const scale = g.int(7);
      switch (i % 10) {
        case 0:
          check(
            `${x} + ${y}`,
            () => D(x).plus(y).toString(),
            () => rs.decAdd(x, y),
          );
          break;
        case 1:
          check(
            `${x} - ${y}`,
            () => D(x).minus(y).toString(),
            () => rs.decSub(x, y),
          );
          break;
        case 2:
          check(
            `${x} × ${y}`,
            () => D(x).times(y).toString(),
            () => rs.decMul(x, y),
          );
          break;
        case 3:
          check(
            `${x} ÷ ${y}`,
            () => D(x).div(y).toString(),
            () => rs.decDiv(x, y),
          );
          break;
        case 4:
          check(
            `round(${x}, ${scale})`,
            () => round(x, scale).toString(),
            () => rs.decRound(x, scale),
          );
          break;
        case 5:
          check(
            `toDec(${x}, ${scale})`,
            () => toDec(x, scale),
            () => rs.toDec(x, scale),
          );
          break;
        case 6:
          check(
            `cmp(${x}, ${y})`,
            () => D(x).cmp(y),
            () => rs.decCmp(x, y),
          );
          break;
        case 7:
          check(
            `pctOf(${x}, ${y})`,
            () => pctOf(x, y).toString(),
            () => rs.pctOf(x, y),
          );
          break;
        case 8: {
          const list = [x, y, g.dec(), g.dec()];
          check(
            `sum(${list.join(', ')})`,
            () => sum(list).toString(),
            () => rs.decSum(list),
          );
          break;
        }
        default: {
          const t = g.typed();
          check(
            `parseDecimalInput(${JSON.stringify(t)})`,
            () => parseDecimalInput(t),
            () => rs.parseDecimalInput(t),
          );
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it(`clase Decimal (reemplazo de big.js): ${N} operaciones dan el mismo texto`, () => {
    const g = makeGen(20261206);
    const mismatches: string[] = [];
    const run = (f: () => unknown) => {
      try {
        const v = f();
        return typeof v === 'object' && v !== null ? `obj:${String(v)}` : v;
      } catch {
        return 'ERROR';
      }
    };
    for (let i = 0; i < N; i++) {
      const x = g.int(50) === 0 ? '' : g.dec();
      const y = g.int(50) === 0 ? '' : g.dec();
      const dp = g.int(7);
      const rm = ([0, 1, 3] as const)[g.int(3)]!;
      const num = g.int(20) === 0 ? g.r() * 10 ** g.int(25) * (g.r() < 0.3 ? -1 : 1) : g.int(1000);
      const ops: Array<[string, () => unknown, () => unknown]> = [
        [`new(${x})`, () => D(x).toString(), () => app.D(x).toString()],
        [`new Decimal(${x})`, () => new Big(x).toString(), () => new Decimal(x).toString()],
        [`new(${num})`, () => D(num).toString(), () => app.D(num).toString()],
        [`${x} + ${y}`, () => D(x).plus(y), () => app.D(x).plus(y)],
        [`${x} - ${y}`, () => D(x).minus(D(y)), () => app.D(x).minus(app.D(y))],
        [`${x} × ${num}`, () => D(x).times(num), () => app.D(x).times(num)],
        [`${x} ÷ ${y}`, () => D(x).div(y), () => app.D(x).div(y)],
        [`cmp/eq/lt/gte(${x}, ${y})`, () => [D(x).cmp(y), D(x).eq(y), D(x).lt(y), D(x).gte(y), D(x).gt(y), D(x).lte(y)].join(), () => [app.D(x).cmp(y), app.D(x).eq(y), app.D(x).lt(y), app.D(x).gte(y), app.D(x).gt(y), app.D(x).lte(y)].join()],
        [`round(${x}, ${dp}, ${rm})`, () => D(x).round(dp, rm), () => app.D(x).round(dp, rm)],
        [`round(${x})`, () => D(x).round(), () => app.D(x).round()],
        [`toFixed(${x}, ${dp})`, () => D(x).toFixed(dp), () => app.D(x).toFixed(dp)],
        [`toFixed(${x})`, () => D(x).toFixed(), () => app.D(x).toFixed()],
        [`abs/neg(${x})`, () => `${D(x).abs().toString()}|${D(x).neg().toString()}`, () => `${app.D(x).abs().toString()}|${app.D(x).neg().toString()}`],
        [`JSON/Number(${x})`, () => `${JSON.stringify({ v: D(x) })}|${Number(D(x))}`, () => `${JSON.stringify({ v: app.D(x) })}|${Number(app.D(x))}`],
        [`toDec/roundUnitCost(${x})`, () => `${toDec(x, dp)}|${round(x, 4).toString()}`, () => `${app.toDec(x, dp)}|${app.roundUnitCost(x).toString()}`],
        [`sum/pctOf(${x}, ${y})`, () => `${sum([x, y, '1.5']).toString()}|${pctOf(x, y).toString()}`, () => `${app.sum([x, y, '1.5']).toString()}|${app.pctOf(x, y).toString()}`],
        [`isValidDec/parse(${x})`, () => `${String(isValidDecRef(x))}|${parseDecimalInput(x)}`, () => `${String(app.isValidDec(x))}|${app.parseDecimalInput(x)}`],
      ];
      const [label, ts, rust] = ops[i % ops.length]!;
      const a = run(ts);
      const b = run(rust);
      if (a !== b && mismatches.length < 20) mismatches.push(`${label}: big.js=${String(a)} Decimal=${String(b)}`);
    }
    expect(mismatches).toEqual([]);
  });

  it('rechaza el mismo texto inválido que big.js', () => {
    for (const bad of ['+1', ' 1', '.', '1e', 'abc', '1..2', '--1', '1e+']) {
      expect(() => D(bad)).toThrow();
      expect(() => rs.decAdd(bad, '0')).toThrow();
      expect(() => app.D(bad)).toThrow();
      expect(() => app.D('1').plus(bad)).toThrow();
    }
    expect(() => new Big('')).toThrow();
    expect(() => new Decimal('')).toThrow();
    expect(() => app.D('1').plus('')).toThrow();
  });

  it('división por cero falla en ambos', () => {
    expect(() => D('1').div('0')).toThrow();
    expect(() => rs.decDiv('1', '0')).toThrow();
    expect(() => app.D('1').div('0')).toThrow();
  });
});
