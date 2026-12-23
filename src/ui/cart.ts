/**
 * Pedido en armado desde el catálogo (botones + y − de cada tarjeta, como Kyte o Treinta).
 * Sólo guarda qué productos y cuántas unidades: precios y costos se toman al abrir el pedido.
 * Vive en este dispositivo (localStorage) para no perderlo si se cierra la app.
 */
import { useSyncExternalStore } from 'react';

export interface CartLine {
  productId: string;
  /** '' = sin variante. */
  variantId: string;
  qty: number;
}

const KEY = 'qm-cart';
let lines: CartLine[] = read();
const subs = new Set<() => void>();

function read(): CartLine[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter((l): l is CartLine => !!l && typeof l.productId === 'string' && typeof l.variantId === 'string' && Number.isInteger(l.qty) && l.qty > 0);
  } catch {
    return [];
  }
}

function write(next: CartLine[]) {
  lines = next;
  try {
    if (next.length) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    /* almacenamiento lleno o bloqueado: el pedido sigue en memoria */
  }
  subs.forEach((f) => f());
}

export function subscribeCart(f: () => void) {
  subs.add(f);
  return () => subs.delete(f);
}
export const getCart = () => lines;

export function useCart(): CartLine[] {
  return useSyncExternalStore(subscribeCart, getCart, getCart);
}

export function cartQty(cart: CartLine[], productId: string, variantId?: string): number {
  return cart.filter((l) => l.productId === productId && (variantId === undefined || l.variantId === variantId)).reduce((a, l) => a + l.qty, 0);
}

/** Suma (o resta, con `delta` negativo) unidades. En 0 el renglón se quita. */
export function changeCart(productId: string, variantId: string, delta: number) {
  const i = lines.findIndex((l) => l.productId === productId && l.variantId === variantId);
  if (i < 0) {
    if (delta > 0) write([...lines, { productId, variantId, qty: delta }]);
    return;
  }
  const qty = (lines[i]?.qty ?? 0) + delta;
  write(qty > 0 ? lines.map((l, j) => (j === i ? { ...l, qty } : l)) : lines.filter((_, j) => j !== i));
}

export function clearCart() {
  write([]);
}
