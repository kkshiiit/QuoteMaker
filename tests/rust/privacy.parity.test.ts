// @vitest-environment node
/**
 * Paso 5 de docs/RUST.md: los documentos públicos (presupuesto, recibo y producto compartido) que
 * arma Rust tienen que ser idénticos a los de la implementación TypeScript anterior
 * (tests/rust/reference/public*.ts), y ninguno puede contener datos internos.
 *
 * Cada entrada lleva campos internos con valores «canario»: si alguno aparece en el documento
 * (o en su JSON), hubo una filtración.
 */
import { describe, expect, it } from 'vitest';
import { PUBLIC_PRODUCT_ALLOWLIST, buildPublicProduct } from '../../src/privacy/publicProduct';
import { PUBLIC_DOCUMENT_ALLOWLIST, buildPublicQuoteDocument } from '../../src/privacy/publicQuote';
import { PUBLIC_RECEIPT_ALLOWLIST, buildPublicReceipt } from '../../src/privacy/publicReceipt';
import type { BusinessSettings, Product, Quote, Sale } from '../../src/domain/types';
import { callCore, core } from '../../src/wasm/core';
import { gen, same } from './parity';
import * as tsProduct from './reference/publicProduct';
import * as tsQuote from './reference/publicQuote';
import * as tsReceipt from './reference/publicReceipt';

type G = ReturnType<typeof gen>;

const CANARIES = ['987654.3210', 'SECRETO-INTERNO', 'Proveedor Oculto', '4321.98', 'MARGEN-77', 'costo-real-envio', 'sk-canario'];
const TEXTS = ['Mesa', '  ', '', ' Silla ', '﻿Roble　', 'Envío a domicilio', 42, null, undefined];

/** Lo interno que nunca puede salir. */
const internal = () => ({
  unitCost: '987654.3210',
  supplier: 'Proveedor Oculto',
  internalNotes: 'SECRETO-INTERNO',
  marginPct: 'MARGEN-77',
  costHistory: [{ cost: '987654.3210' }],
});

const text = (g: G) => g.pick(TEXTS);
const pct = (g: G) => g.pick([g.amount(2), '', '0', '21', '10.5', undefined]);

function items(g: G) {
  return Array.from({ length: g.int(5) }, (_, i) => ({
    id: `it${i}`,
    description: text(g),
    unit: g.pick(['u', 'm', '', 7]),
    quantity: g.pick([g.amount(3), '1', '0', '']),
    unitPrice: g.amount(6),
    discountPct: pct(g),
    ...internal(),
  }));
}

function settings(g: G): BusinessSettings {
  return {
    businessName: text(g),
    legalName: text(g),
    taxId: g.pick(['30-1', '', 5]),
    phone: g.pick(['11 5555', '']),
    email: g.pick(['a@b.c', '']),
    address: g.pick(['Calle 1', '']),
    website: g.pick(['https://x.test', '']),
    currency: g.pick(['ARS', 'USD', '']),
    locale: g.pick(['es-AR', 'en-US', '']),
    taxLabel: g.pick(['IVA', '', 3]),
    showBusinessTaxId: g.pick([true, false, 0, 1, '', 'sí', null]),
    showBusinessContactPhone: g.pick([true, false]),
    showBusinessContactEmail: g.pick([true, false, undefined]),
    showBusinessAddress: g.pick([true, false]),
    instagram: g.pick(['@chediek.home', '', 'https://instagram.com/x', 'no válido!']),
    facebook: g.pick(['', 'chediek']),
    tiktok: g.pick(['', '@chediek']),
    defaultTargetMarginPct: 'MARGEN-77',
    supabaseAnonKey: 'sk-canario',
  } as unknown as BusinessSettings;
}

function customer(g: G) {
  return { name: text(g), phone: g.pick(['11', '']), email: g.pick(['c@d.e', '']), address: text(g), taxId: g.pick(['20-1', '', 9]), notes: 'SECRETO-INTERNO' };
}

function quote(g: G): Quote {
  const frozen =
    g.r() < 0.4
      ? {
          frozenAt: '2026-12-01T00:00:00Z',
          business: g.r() < 0.8 ? { businessName: text(g), legalName: text(g), taxId: '20-9', phone: '1', email: '', address: text(g), website: '' } : null,
          customer: customer(g),
          items: items(g),
          globalDiscountPct: pct(g),
          taxPct: pct(g),
          taxLabel: g.pick(['IVA', '', undefined, null]),
          shippingCharged: g.amount(4),
          shippingCost: '4321.98',
          conditions: text(g),
          commercialNotes: text(g),
          issueDate: '2026-12-01',
          validUntil: g.pick(['2026-12-15', '']),
          currency: g.pick(['USD', '', undefined, null]),
        }
      : null;
  return {
    id: 'q1',
    status: g.pick(['draft', 'sent', 'accepted']),
    number: g.pick(['P-00001', '', 'P 7/a']),
    customerSnapshot: customer(g),
    items: items(g),
    globalDiscountPct: pct(g),
    taxPct: pct(g),
    shippingCharged: g.amount(4),
    shippingCost: '4321.98',
    conditions: text(g),
    commercialNotes: text(g),
    internalNotes: 'SECRETO-INTERNO',
    issueDate: '2026-12-01',
    validUntil: g.pick(['2026-12-20', '']),
    frozen,
    events: [{ type: 'status', note: 'costo-real-envio' }],
  } as unknown as Quote;
}

function sale(g: G): Sale {
  return {
    id: 's1',
    number: g.pick(['V-00001', '']),
    date: '2026-12-02',
    status: g.pick(['borrador', 'confirmado', 'entregado', 'cancelado', undefined, '']),
    cancelled: g.r() < 0.1,
    channel: g.pick(['presencial', 'online']),
    platform: 'Instagram',
    customerName: text(g),
    items: items(g).map((it) => ({ ...it, productId: 'p1', variantId: 'a' })),
    globalDiscountPct: pct(g),
    taxPct: pct(g),
    shippingCharged: g.amount(3),
    payments: g.r() < 0.3 ? undefined : Array.from({ length: g.int(3) }, (_, i) => ({ id: `p${i}`, date: '2026-12-02', amount: g.amount(4) || '1', method: text(g), note: text(g), cost: '4321.98' })),
    delivery:
      g.r() < 0.4
        ? undefined
        : { mode: g.pick(['envio', 'retiro', 'otro']), address: text(g), date: g.pick(['', '2026-12-10', undefined]), internalCost: '4321.98', internalNote: 'costo-real-envio' },
    paymentMethod: text(g),
    notes: 'SECRETO-INTERNO',
  } as unknown as Sale;
}

function product(g: G): Product {
  return {
    id: 'p1',
    name: text(g),
    description: text(g),
    unit: g.pick(['u', 'm2', '']),
    currentCost: '987654.3210',
    supplierId: 'Proveedor Oculto',
    internalNotes: 'SECRETO-INTERNO',
    images: ['data:image/png;base64,SECRETO-INTERNO'],
  } as unknown as Product;
}

/** Si el armado lanza (igual en las dos versiones, lo verifica `same`), no hay documento que revisar. */
function assertNoCanaries(label: string, build: () => unknown) {
  let doc: unknown;
  try {
    doc = build();
  } catch {
    return;
  }
  const json = JSON.stringify(doc);
  for (const c of CANARIES) expect(json.includes(c), `${label}: se filtró ${c}`).toBe(false);
}

describe('paso 5: documentos públicos armados en Rust', () => {
  it('las allowlists de Rust son las mismas que las de TypeScript', () => {
    const rs = JSON.parse(callCore(core.publicAllowlistsJson)) as Record<string, unknown>;
    expect(rs).toEqual({ quote: PUBLIC_DOCUMENT_ALLOWLIST, receipt: PUBLIC_RECEIPT_ALLOWLIST, product: PUBLIC_PRODUCT_ALLOWLIST });
  });

  it('presupuestos: 3.000 casos idénticos a la versión TS y sin datos internos', () => {
    const g = gen(51);
    for (let i = 0; i < 3000; i++) {
      const q = quote(g);
      const s = settings(g);
      const opts = g.pick([{}, { includeSocials: false }, { includeSocials: true }]);
      same(`presupuesto #${i}`, () => tsQuote.buildPublicQuoteDocument(q, s, opts), () => buildPublicQuoteDocument(q, s, opts));
      assertNoCanaries(`presupuesto #${i}`, () => buildPublicQuoteDocument(q, s, opts));
    }
  });

  it('recibos: 3.000 casos idénticos a la versión TS y sin datos internos', () => {
    const g = gen(52);
    for (let i = 0; i < 3000; i++) {
      const v = sale(g);
      const s = settings(g);
      const opts = g.pick([{}, { includeSocials: false }]);
      same(`recibo #${i}`, () => tsReceipt.buildPublicReceipt(v, s, opts), () => buildPublicReceipt(v, s, opts));
      assertNoCanaries(`recibo #${i}`, () => buildPublicReceipt(v, s, opts));
    }
  });

  it('productos compartidos: 3.000 casos idénticos a la versión TS y sin datos internos', () => {
    const g = gen(53);
    for (let i = 0; i < 3000; i++) {
      const p = product(g);
      const s = settings(g);
      const price = g.pick([null, '', '1234.5', '0']);
      const opts = { includePrice: g.r() < 0.5, includeSocials: g.r() < 0.5 };
      same(`producto #${i}`, () => tsProduct.buildPublicProduct(p, s, price, opts), () => buildPublicProduct(p, s, price, opts));
      assertNoCanaries(`producto #${i}`, () => buildPublicProduct(p, s, price, opts));
    }
  });
});
