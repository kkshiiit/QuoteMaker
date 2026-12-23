/**
 * Botones + y − de cada producto del catálogo y barra «Ver pedido» (como Kyte y Treinta).
 * Si el producto tiene varios colores o talles, el + abre una hoja para elegir cuál.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../data/db';
import { suggestedPrice } from '../../data/services';
import { D, sum } from '../../domain/money';
import { variantLabel, type StockLine } from '../../domain/stock';
import type { Product } from '../../domain/types';
import { cartQty, changeCart, clearCart, useCart } from '../cart';
import { useCoreReady, useMoney, useSettings } from '../hooks';
import { Icon } from './Icon';
import { Swatch } from './StockPanel';
import { Dialog, useToast } from './ui';

interface StockInfo {
  lines: StockLine[];
  total: string;
  low: boolean;
}

/** Unidades que todavía se pueden sumar al pedido (null = sin control de stock). */
function room(stock: StockInfo | null, variantId: string, inCart: number): number | null {
  if (!stock) return null;
  const line = stock.lines.find((l) => l.variantId === variantId);
  const avail = D(line ? line.qty : stock.total);
  return Math.max(0, Math.floor(avail.toNumber()) - inCart);
}

function Stepper({ label, qty, onMinus, onPlus, plusDisabled }: { label: string; qty: number; onMinus: () => void; onPlus: () => void; plusDisabled?: boolean }) {
  return (
    <div className="qty-ctl" role="group" aria-label={`Cantidad en el pedido: ${label}`}>
      <button type="button" className="qty-btn" aria-label={qty === 1 ? `Quitar ${label} del pedido` : `Restar una unidad de ${label}`} onClick={onMinus}>
        <Icon name={qty === 1 ? 'trash' : 'minus'} />
      </button>
      <span className="qty-num num" aria-live="polite">
        {qty}
      </span>
      <button type="button" className="qty-btn" aria-label={`Sumar una unidad de ${label}`} onClick={onPlus} aria-disabled={plusDisabled || undefined}>
        <Icon name="plus" />
      </button>
    </div>
  );
}

export function AddToOrder({ product, stock }: { product: Product; stock: StockInfo | null }) {
  const cart = useCart();
  const toast = useToast();
  const [choosing, setChoosing] = useState(false);
  const variants = product.variants ?? [];
  const multi = variants.length > 1;
  const single = variants.length === 1 ? (variants[0]?.id ?? '') : '';
  const qty = cartQty(cart, product.id);
  const soldOut = !!stock && D(stock.total).lte(0);

  const plus = (variantId: string, label: string) => {
    const r = room(stock, variantId, cartQty(cart, product.id, variantId));
    if (r !== null && r <= 0) {
      toast(`No hay más stock de ${label}`, 'error');
      return;
    }
    changeCart(product.id, variantId, 1);
  };

  return (
    <div className="order-ctl">
      {qty === 0 ? (
        <button
          type="button"
          className="add-btn"
          aria-label={soldOut ? `${product.name}: sin stock` : `Agregar ${product.name} al pedido`}
          aria-disabled={soldOut || undefined}
          onClick={() => (soldOut ? toast(`${product.name} no tiene stock`, 'error') : multi ? setChoosing(true) : plus(single, product.name))}
        >
          <Icon name="plus" />
        </button>
      ) : multi ? (
        <button type="button" className="add-btn add-btn-count" aria-label={`${product.name}: ${qty} en el pedido. Cambiar colores o talles`} onClick={() => setChoosing(true)}>
          <span className="num">{qty}</span>
        </button>
      ) : (
        <Stepper label={product.name} qty={qty} onMinus={() => changeCart(product.id, single, -1)} onPlus={() => plus(single, product.name)} plusDisabled={room(stock, single, qty) === 0} />
      )}
      {multi && (
        <Dialog
          open={choosing}
          onClose={() => setChoosing(false)}
          title={product.name}
          className="sheet"
          actions={
            <button type="button" className="btn btn-primary" onClick={() => setChoosing(false)}>
              Listo
            </button>
          }
        >
          <p className="small muted">Elegí color o talle y cuántas unidades.</p>
          <ul className="variant-pick">
            {variants.map((v) => {
              const label = variantLabel(v) || 'Variante';
              const n = cartQty(cart, product.id, v.id);
              const line = stock?.lines.find((l) => l.variantId === v.id);
              const out = !!line && D(line.qty).lte(0);
              return (
                <li key={v.id}>
                  {v.colorHex ? <Swatch hex={v.colorHex} size={22} /> : <span className="cswatch cswatch-none" aria-hidden="true" />}
                  <span className="grow">
                    <span className="title">{label}</span>
                    {line && <span className={`small ${out ? 'danger-text' : line.low ? 'warn-text' : 'muted'}`}>{out ? 'Sin stock' : `${D(line.qty).toString()} ${D(line.qty).eq(1) ? 'disponible' : 'disponibles'}`}</span>}
                  </span>
                  {n === 0 ? (
                    <button type="button" className="btn btn-sm" aria-label={`Agregar ${product.name} ${label}`} aria-disabled={out || undefined} onClick={() => (out ? toast(`No hay stock de ${label}`, 'error') : plus(v.id, label))}>
                      <Icon name="plus" />
                      Agregar
                    </button>
                  ) : (
                    <Stepper label={`${product.name} ${label}`} qty={n} onMinus={() => changeCart(product.id, v.id, -1)} onPlus={() => plus(v.id, label)} plusDisabled={room(stock, v.id, n) === 0} />
                  )}
                </li>
              );
            })}
          </ul>
        </Dialog>
      )}
    </div>
  );
}

/** Barra fija «Ver pedido» con unidades y total, mientras haya algo en el pedido. */
export function CartBar() {
  const cart = useCart();
  const money = useMoney();
  const settings = useSettings();
  const coreReady = useCoreReady();
  const ids = [...new Set(cart.map((l) => l.productId))].sort().join(',');
  const products = useLiveQuery(async () => (ids ? (await db.products.bulkGet(ids.split(','))).filter((p): p is Product => !!p) : []), [ids]);
  if (!cart.length) return null;
  const units = cart.reduce((a, l) => a + l.qty, 0);
  let total: string | null = null;
  if (coreReady && products) {
    const byId = new Map(products.map((p) => [p.id, p]));
    total = sum(
      cart.map((l) => {
        const p = byId.get(l.productId);
        const price = p ? (p.manualPrice ?? suggestedPrice(p, settings) ?? '0') : '0';
        return D(price).times(l.qty);
      }),
    ).toString();
  }
  return (
    <div className="cart-bar" role="region" aria-label="Pedido en armado">
      <button type="button" className="btn btn-icon btn-ghost cart-clear" aria-label="Vaciar el pedido" onClick={clearCart}>
        <Icon name="trash" />
      </button>
      <Link className="cart-go" to="/ventas/nueva?tipo=pedido&carrito=1">
        <span className="cart-count num" aria-hidden="true">
          {units}
        </span>
        <span className="grow">
          Ver pedido
          <span className="sr-only">
            : {units} {units === 1 ? 'unidad' : 'unidades'}
          </span>
        </span>
        <span className="num cart-total">{total !== null ? money(total) : '…'}</span>
      </Link>
    </div>
  );
}
