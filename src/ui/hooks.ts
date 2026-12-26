import { useLiveQuery } from 'dexie-react-hooks';
import { stockBalances } from '../domain/stock';
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { isCoreReady, subscribeCore } from '../wasm/core';
import { db } from '../data/db';
import { defaultPreferences, defaultSettings, SETTINGS_ID } from '../data/defaults';
import { formatMoney, formatPct, type Dec } from '../domain/money';
import type { Decimal } from '../domain/decimal';
import type { BusinessSettings, Preferences } from '../domain/types';
import { skinOf, type Skin } from './theme/theme';

export function useSettings(): BusinessSettings {
  const s = useLiveQuery(() => db.settings.get(SETTINGS_ID), []);
  return useMemo(() => ({ ...defaultSettings(), ...(s ?? {}) }), [s]);
}

export function usePrefs(): [Preferences, (patch: Partial<Preferences>) => Promise<void>] {
  const p = useLiveQuery(() => db.prefs.get('prefs'), []);
  const prefs = useMemo(() => ({ ...defaultPreferences(), ...(p ?? {}) }), [p]);
  const update = useCallback(async (patch: Partial<Preferences>) => {
    const cur = { ...defaultPreferences(), ...((await db.prefs.get('prefs')) ?? {}) };
    const next = { ...cur, ...patch, id: 'prefs' as const };
    await db.prefs.put(next);
    try {
      localStorage.setItem('qm-theme', JSON.stringify({ themeMode: next.themeMode, paletteId: next.paletteId, customAccent: next.customAccent }));
    } catch {
      /* almacenamiento no disponible: el tema igual se aplica desde IndexedDB */
    }
  }, []);
  return [prefs, update];
}

/**
 * Importe para mostrar en pantalla, como en el diseño: «$24.990» (sin centavos cuando son
 * cero y sin espacio después del signo). Con centavos: «$24.990,50». Los PDF y el mensaje de
 * presupuesto siguen usando `formatMoney` completo.
 */
export function formatMoneyShort(v: Dec | Decimal, currency = 'ARS', locale = 'es-AR'): string {
  const full = formatMoney(v, currency, locale);
  return full.replace(/[.,]00(?=\D*$)/, '').replace(/^(-?)(\$|US\$|€)[\s\u00a0]+/, '$1$2');
}

export function useMoney() {
  const s = useSettings();
  return useCallback((v: Dec | Decimal | null | undefined) => (v === null || v === undefined || v === '' ? '—' : formatMoneyShort(v, s.currency, s.locale)), [s.currency, s.locale]);
}

/** Estilo general activo (diseño Chediek Home o familia Shitakoi). */
export function useSkin(): Skin {
  const [prefs] = usePrefs();
  return skinOf(prefs);
}

export const pct = (v: Decimal | null) => formatPct(v);

/** Saldos de stock (todos los productos, o sólo uno). Se recalculan solos al cambiar movimientos. */
export function useStockBalances(productId?: string): Map<string, string> | undefined {
  return useLiveQuery(async () => stockBalances(productId ? await db.stockMoves.where('productId').equals(productId).toArray() : await db.stockMoves.toArray()), [productId]);
}

/** «1 venta» / «3 ventas»: plurales correctos en lugar de «venta(s)». */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** `true` cuando el núcleo de cálculo (Rust → WebAssembly) ya cargó. Para pantallas que se dibujan antes. */
export function useCoreReady(): boolean {
  return useSyncExternalStore(subscribeCore, isCoreReady, isCoreReady);
}
