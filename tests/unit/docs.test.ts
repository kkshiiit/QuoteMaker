// @vitest-environment node
/**
 * Leyes de documentos de Shitakoi (docs/LEYES-DOCUMENTOS.md): genera muestras reales del
 * presupuesto y el recibo en PDF y de los textos para WhatsApp, y revisa lo que se puede
 * revisar solo. Con DOCS_OUT=<carpeta> también guarda las muestras para mirarlas como imagen.
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildPublicQuoteDocument } from '../../src/privacy/publicQuote';
import { generateQuotePdf } from '../../src/privacy/pdf';
import { buildWhatsAppMessage } from '../../src/privacy/whatsapp';
import { buildPublicReceipt, receiptText } from '../../src/privacy/publicReceipt';
import { generateReceiptPdf } from '../../src/privacy/receiptPdf';
import { buildPublicProduct, productShareText } from '../../src/privacy/publicProduct';
import { formatMoney } from '../../src/domain/money';
import { defaultSettings } from '../../src/data/defaults';
import type { BusinessSettings, Product, Quote, Sale } from '../../src/domain/types';

const OUT = process.env.DOCS_OUT;
if (OUT) mkdirSync(OUT, { recursive: true });
const save = (name: string, data: Uint8Array | string) => OUT && writeFileSync(join(OUT, name), data);

function settings(): BusinessSettings {
  return {
    ...defaultSettings(),
    businessName: 'Chediek Home',
    phone: '+54 9 11 5555-0000',
    email: 'ventas@chediek.example',
    address: 'Av. Rivadavia 4520, Caballito, Ciudad Autónoma de Buenos Aires',
    taxId: '20-11111111-1',
    showBusinessTaxId: true,
    instagram: 'chediekhome',
  } as BusinessSettings;
}

function quote(many = false): Quote {
  const base = [
    { id: 'a', productId: 'p1', description: 'Juego de sábanas 100 % algodón percal 200 hilos, Queen, color arena', unit: 'u', quantity: '2', unitPrice: '84990', discountPct: '5', unitCost: '1' },
    { id: 'b', productId: 'p2', description: 'Almohada de fibra siliconada', unit: 'u', quantity: '4', unitPrice: '15990', discountPct: '0', unitCost: '1' },
    { id: 'c', productId: 'p3', description: 'Acolchado reversible 2 1/2 plazas', unit: 'u', quantity: '1', unitPrice: '1249990', discountPct: '10', unitCost: '1' },
  ];
  const items = many ? Array.from({ length: 36 }, (_, i) => ({ ...base[i % 3]!, id: 'i' + i, quantity: String((i % 5) + 1) })) : base;
  return {
    id: 'q1',
    createdAt: '2026-12-20T10:00:00Z',
    updatedAt: '2026-12-20T10:00:00Z',
    number: many ? 'P-01234' : 'P-00042',
    customerId: 'c1',
    customerSnapshot: { name: 'María de los Ángeles Fernández Núñez', phone: '+54 9 11 4444-1234', email: 'mariadelosangeles@example.com', address: 'Av. Siempreviva 742, piso 3 B', taxId: '' },
    status: 'sent',
    issueDate: '2026-12-20',
    validUntil: '2027-01-04',
    items,
    globalDiscountPct: '5',
    taxPct: '21',
    shippingCharged: '8000',
    shippingCost: '1',
    conditions: 'Seña del 50 % para reservar. Entrega en 10 días hábiles. Precios en pesos argentinos.',
    commercialNotes: 'Incluye envío dentro de CABA.',
    internalNotes: '',
    frozen: null,
    events: [],
  } as Quote;
}

function sale(): Sale {
  return {
    id: 's1',
    createdAt: '2026-12-20T10:00:00Z',
    updatedAt: '2026-12-20T10:00:00Z',
    number: 'V-00042',
    date: '2026-12-20',
    channel: 'online',
    platform: 'Instagram',
    customerId: 'c1',
    customerName: 'Lucía Fernández',
    items: [
      { id: 'a', productId: 'p1', variantId: 'v1', description: 'Sábana algodón (Rosa · Queen)', unit: 'u', quantity: '2', unitPrice: '24990', discountPct: '0', unitCost: '1' },
      { id: 'b', productId: 'p2', description: 'Vela de soja', unit: 'u', quantity: '1', unitPrice: '3990', discountPct: '0', unitCost: '1' },
    ],
    globalDiscountPct: '0',
    taxPct: '0',
    shippingCharged: '3500',
    paymentMethod: 'Transferencia',
    quoteId: null,
    notes: '',
    cancelled: false,
    status: 'confirmado',
    payments: [{ id: 'p', date: '2026-12-20', amount: '26735', method: 'Transferencia', note: 'Seña' }],
    delivery: { mode: 'envio', address: 'Av. Siempreviva 742', date: '2026-12-23', internalCost: '1', internalNote: '' },
  } as Sale;
}

// Símbolos que en algunos Android salen como cuadraditos, rayas largas y emojis.
const PROHIBIDOS = /[\u2713\u2714\u27a4\u26a0\u2610\u2611\u2014\u2212\u2022]|[\u{1F300}-\u{1FAFF}]/u;
const latin = (b: Uint8Array) => Buffer.from(b).toString('latin1');

function revisarTexto(t: string) {
  expect(t).not.toMatch(PROHIBIDOS);
  const L = t.split('\n');
  // Un renglón vacío antes de cada ítem (los ítems empiezan con la cantidad y «×»).
  L.forEach((l, i) => {
    if (/^\*?\d[\d.,]* .*× /.test(l)) expect(L[i - 1], 'renglón vacío antes de «' + l + '»').toBe('');
  });
  // Mensajes de un negocio a sus clientes: la última línea es del negocio, no de la app.
}

async function revisarPdf(bytes: Uint8Array) {
  const raw = latin(bytes);
  expect(raw).toMatch(/\/MediaBox \[0 0 595\.2\d* 841\.8\d*\]/);
  expect(raw).toMatch(/\/Title \(/);
  expect(raw).toMatch(/\/Lang \(es-AR\)/);
}

describe('documentos que comparte QuoteMaker', () => {
  it('presupuesto en PDF, corto y largo', async () => {
    const pdfs: Uint8Array[] = [];
    for (const many of [false, true]) {
      const { bytes } = await generateQuotePdf(buildPublicQuoteDocument(quote(many), settings(), { includeSocials: true }), { accent: '#9d2f4f' });
      save(many ? 'presupuesto-largo.pdf' : 'presupuesto.pdf', bytes);
      pdfs.push(bytes);
    }
    for (const b of pdfs) await revisarPdf(b);
  });
  it('recibo en PDF', async () => {
    const { bytes } = await generateReceiptPdf(buildPublicReceipt(sale(), settings(), { includeSocials: true }), { accent: '#9d2f4f' });
    save('recibo.pdf', bytes);
    await revisarPdf(bytes);
  });
  it('textos para WhatsApp', () => {
    const q = buildWhatsAppMessage(buildPublicQuoteDocument(quote(), settings(), { includeSocials: true })).text;
    save('presupuesto-whatsapp.txt', q);
    const r = buildPublicReceipt(sale(), settings(), { includeSocials: true });
    const rt = receiptText(r, (v) => formatMoney(v, r.currency, r.locale));
    save('recibo-whatsapp.txt', rt);
    const p = buildPublicProduct({ id: 'p', name: 'Acolchado reversible', description: 'Microfibra suave, 2 1/2 plazas.', unit: 'u' } as unknown as Product, settings(), '89990', { includePrice: true, includeSocials: true });
    const pt = productShareText(p);
    save('producto-whatsapp.txt', pt);
    revisarTexto(q);
    revisarTexto(rt);
    expect(pt).not.toMatch(PROHIBIDOS);
  });
});
