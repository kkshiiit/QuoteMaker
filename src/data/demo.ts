/**
 * Datos de ejemplo 100 % ficticios (para probar la app, capturas y pruebas e2e).
 * Se cargan con las mismas funciones de negocio que usa la UI.
 */
import { addDays } from '../domain/quote';
import { initCore } from '../wasm/core';
import type { Customer, Product, Sale, Supplier } from '../domain/types';
import { db } from './db';
import { newId, todayIso } from './defaults';
import { createBase, putRecord } from './repo';
import {
  changeQuoteStatus,
  createQuote,
  emptyCustomer,
  emptyExpense,
  emptyProduct,
  emptyPurchase,
  emptySale,
  emptySupplier,
  getSettings,
  itemFromProduct,
  saveExpense,
  savePurchase,
  saveProduct,
  saveQuote,
  saveSale,
  addStockMove,
  saveSettings,
  suggestedPrice,
} from './services';

export async function isDatabaseEmpty(): Promise<boolean> {
  const counts = await Promise.all([db.products.count(), db.quotes.count(), db.customers.count(), db.purchases.count()]);
  return counts.every((c) => c === 0);
}

const SAB_COLORS: Array<[string, string]> = [
  ['Blanco', '#ffffff'],
  ['Gris', '#bdbabb'],
  ['Rosa', '#e7b7b9'],
  ['Beige', '#eedcc6'],
  ['Negro', '#2a2526'],
];

export async function loadDemoData(): Promise<void> {
  await initCore(); // los costos y precios de ejemplo se calculan con el núcleo
  const today = todayIso();
  const d = (n: number) => addDays(today, -n);
  const s = await getSettings();
  await saveSettings({
    ...s,
    businessName: 'Chediek Home',
    legalName: 'Chediek Home (ejemplo)',
    phone: '+54 9 11 5555-0100',
    email: 'hola@chediek-home.example',
    address: 'Av. Ficticia 1234, Buenos Aires',
    website: 'chediek-home.example',
    instagram: '@chediek.home.ejemplo',
    facebook: 'facebook.com/chediek.home.ejemplo',
    tiktok: '@chediek.home.ejemplo',
    defaultTaxPct: '21',
    defaultTargetMarginPct: '40',
    defaultPctCharges: '4',
    estimatedMonthlyUnits: '170',
    quotePrefix: 'CH-',
    defaultConditions: 'Seña del 50 % para confirmar. Entrega en 10 días hábiles. Precios válidos hasta la fecha indicada.',
  });

  const cat = async (name: string) => putRecord('categories', { ...createBase(), name, archived: false });
  // Las 7 categorías del diseño de Chediek Home (fotos: recortes del diseño de referencia).
  const muebles = await cat('Blanquería');
  for (const n of ['Ropa Niño', 'Ropa Adulto', 'Ropa Bebé']) await cat(n);
  const sahum = await cat('Sahumerios');
  await cat('Hornillos');
  const deco = await cat('Velas');
  const photo = async (name: string): Promise<Partial<Product>> => {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}demo/${name}.webp`);
      if (!r.ok) return {};
      const b = await r.blob();
      const url = await new Promise<string>((ok, ko) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = ko; f.readAsDataURL(b); });
      return { image: url, photos: [url] };
    } catch {
      return {}; // sin red (pruebas unitarias): productos sin foto
    }
  };

  const sup = async (x: Partial<Supplier>) => putRecord('suppliers', { ...emptySupplier(), ...x });
  const maderera = await sup({ name: 'Textil Cásatex (ejemplo)', contactName: 'Ramiro', phone: '11 4000-0001', notes: 'Paga a 30 días.' });
  const textil = await sup({ name: 'Aromas del Sur (ejemplo)', contactName: 'Paula', phone: '11 4000-0002' });

  const prod = async (x: Partial<Product>) => saveProduct({ ...emptyProduct(), ...x });
  const mesa = await prod({
    ...(await photo('sabana')),
    favorite: true,
    name: 'Sábana Ajustable Cásatex',
    description: 'Sábana ajustable de excelente calidad, suave, resistente y de fácil cuidado. Ideal para uso diario.',
    categoryId: muebles.id,
    supplierId: maderera.id,
    sku: 'SAB-AJ',
    unitWeight: '0.9',
    unitVolume: '6',
    manualPrice: '24990',
    trackStock: true,
    variants: SAB_COLORS.flatMap(([color, colorHex]) => ['Full', 'Queen', 'King'].map((size) => ({ id: `sab-${color.toLowerCase()}-${size.toLowerCase()}`, color, colorHex, size }))),
  });
  // 43 sábanas, repartidas entre colores y medidas (42 tras el pedido confirmado)
  for (const [i, v] of (mesa.variants ?? []).entries()) await addStockMove(mesa.id, v.id, String([3, 4, 2][i % 3]! - (i < 2 ? 1 : 0)), 'in', 'Compra a Textil Cásatex');
  const silla = await prod({ ...(await photo('sahumerios')), favorite: true, name: 'Sahumerios', description: 'Varias fragancias, caja de 20 varillas', categoryId: sahum.id, supplierId: textil.id, sku: 'SAH-20', unitWeight: '0.1', unitVolume: '1', manualPrice: '3990' });
  const banco = await prod({ ...(await photo('fundas')), favorite: true, name: 'Fundas de Almohada City Blanco', description: 'Par de fundas 50 × 70 cm, algodón', categoryId: muebles.id, supplierId: maderera.id, sku: 'FUN-CITY', unitWeight: '0.4', unitVolume: '3', manualPrice: '7990' });
  const lampara = await prod({ ...(await photo('velas')), name: 'Velas Aromáticas', description: 'Vela aromática de soja, 250 g', categoryId: deco.id, sku: 'VEL-250', unitWeight: '0.3', unitVolume: '1', manualCost: '4200', manualPrice: '9990', targetMarginPct: '50', favorite: true });
  const cojin = await prod({
    ...(await photo('toallitas')),
    favorite: true,
    name: 'Toallitas de Mano',
    categoryId: muebles.id,
    supplierId: textil.id,
    sku: 'TOA-MANO',
    unitWeight: '0.2',
    unitVolume: '2',
    manualPrice: '4990',
    trackStock: true,
    lowStockAt: '2',
    variants: [
      { id: 'alm-crudo', color: 'Natural', colorHex: '#efe6d2', size: '' },
      { id: 'alm-salvia', color: 'Rosado', colorHex: '#e3b5b0', size: '' },
      { id: 'alm-terracota', color: 'Topo', colorHex: '#a8958c', size: '' },
    ],
  });
  await addStockMove(cojin.id, 'alm-crudo', '8', 'in', 'Compra a Aromas del Sur');
  await addStockMove(cojin.id, 'alm-salvia', '6', 'in', 'Compra a Aromas del Sur');
  await addStockMove(cojin.id, 'alm-terracota', '3', 'in', 'Compra a Aromas del Sur');
  const difusor = await prod({ ...(await photo('difusor')), name: 'Difusor aromático', description: 'Difusor de varillas, 100 ml', categoryId: sahum.id, supplierId: textil.id, sku: 'DIF-100', manualPrice: '8990' });
  await prod({ name: 'Envoltorio para regalo', description: 'Caja, papel y moño', unit: 'servicio', manualCost: '800', manualPrice: '1500' });

  const purchase = async (date: string, supplierId: string, items: Array<[Product, string, string]>, extra = '0', ref = '') => {
    const p = emptyPurchase(s.currency);
    Object.assign(p, { date, supplierId, extraCharges: extra, reference: ref });
    p.items = items.map(([pr, qty, price]) => ({ id: newId(), productId: pr.id, quantity: qty, unitPrice: price, discount: '0', unitWeight: pr.unitWeight, unitVolume: pr.unitVolume }));
    await savePurchase(p);
    return p;
  };
  const p1 = await purchase(d(40), maderera.id, [[mesa, '10', '10500'], [banco, '12', '3600']], '12000', 'FC A-0001-0042');
  const p2 = await purchase(d(25), textil.id, [[silla, '40', '1500'], [cojin, '20', '2100']], '0', 'FC B-0003-0107');
  await purchase(d(5), maderera.id, [[mesa, '6', '11200']], '0', 'FC A-0001-0058');

  await saveExpense({ ...emptyExpense(), date: d(40), category: 'Viáticos', description: 'Viaje al proveedor textil', amount: '8500', target: 'purchase', purchaseId: p1.id, method: 'weight' });
  await saveExpense({ ...emptyExpense(), date: d(40), category: 'Pintura', description: 'Pintura para el local', amount: '6800', target: 'purchase', purchaseId: p1.id, method: 'units' });
  await saveExpense({ ...emptyExpense(), date: d(25), category: 'Envíos', description: 'Flete de la mercadería', amount: '31260', target: 'purchase', purchaseId: p2.id, method: 'value' });
  await saveExpense({ ...emptyExpense(), date: d(20), category: 'Ménsulas', description: 'Ménsulas para estantes', amount: '9600', target: 'products', productIds: [silla.id, banco.id], method: 'units' });
  await saveExpense({ ...emptyExpense(), date: d(3), category: 'Etiquetas para precio', description: 'Rollo de etiquetas', amount: '4500' });

  const oh = async (name: string, category: string, amount: string, include: boolean, frequency: 'monthly' | 'yearly' = 'monthly') =>
    putRecord('overheads', { ...createBase(), name, category, amount, currency: s.currency, frequency, kind: 'fixed' as const, startDate: d(120), endDate: null, active: true, includeInUnitCost: include, notes: '' });
  await oh('Alquiler del local', 'Alquiler', '180000', true);
  await oh('Luz / Electricidad', 'Servicios', '12800', true);
  await oh('Publicidad en redes', 'Publicidad', '35000', false);

  const cust = async (x: Partial<Customer>) => putRecord('customers', { ...emptyCustomer(), ...x });
  const lucia = await cust({ name: 'Lucía Fernández', phone: '+54 9 11 5555-0201', email: 'lucia@example.com', address: 'Calle Imaginaria 742', notes: 'Prefiere entregas por la tarde.' });
  const estudio = await cust({ name: 'María González', phone: '+54 9 11 5555-0202', email: 'maria@example.com', taxId: '27-00000000-0' });
  const martin = await cust({ name: 'Martín Gómez', phone: '+54 9 11 5555-0203' });
  await cust({ name: 'Café Las Palmas', phone: '+54 9 11 5555-0204', email: 'contacto@laspalmas.example' });

  const settings = await getSettings();
  const fresh = async (p: Product) => (await db.products.get(p.id))!;
  const item = async (p: Product, qty: string, disc = '0') => { const f = await fresh(p); return { ...itemFromProduct(f, f.manualPrice ?? suggestedPrice(f, settings)), quantity: qty, discountPct: disc }; };

  const quote = async (c: Customer, items: Awaited<ReturnType<typeof item>>[], extra: Record<string, string> = {}, statuses: Array<'sent' | 'accepted' | 'rejected'> = [], daysAgo = 0) => {
    let q = await createQuote(c);
    q = await saveQuote({ ...q, items, issueDate: d(daysAgo), validUntil: addDays(d(daysAgo), 15), ...extra });
    for (const st of statuses) q = await changeQuoteStatus(q, st);
    return q;
  };
  await quote(estudio, [await item(mesa, '2'), await item(silla, '8', '5'), await item(banco, '2')], { shippingCharged: '25000', shippingCost: '18000' }, ['sent', 'accepted'], 12);
  await quote(lucia, [await item(mesa, '1'), await item(silla, '4')], { shippingCharged: '12000', shippingCost: '9000' }, ['sent'], 6);
  await quote(martin, [await item(lampara, '2'), await item(cojin, '4')], {}, ['sent', 'rejected'], 20);
  await quote(lucia, [await item(cojin, '6')], { globalDiscountPct: '10' }, [], 1);

  // Ventas: en el local y online, con y sin cliente registrado
  const sale = async (x: Partial<Sale>, items: Awaited<ReturnType<typeof item>>[]) => saveSale({ ...emptySale(), ...x, items: items.map((it) => ({ ...it, description: it.description.split(' — ')[0] ?? it.description })) });
  await sale({ date: d(9), channel: 'presencial', customerId: martin.id, customerName: martin.name, paymentMethod: 'Efectivo' }, [await item(lampara, '1')]);
  const v = async (p: Product, qty: string, variantId: string, label: string) => ({ ...(await item(p, qty)), variantId, description: `${p.name} (${label})` });
  await sale({ date: d(4), channel: 'online', platform: 'Instagram', customerId: lucia.id, customerName: lucia.name, paymentMethod: 'Transferencia', shippingCharged: '6000' }, [await v(cojin, '4', 'alm-crudo', 'Natural')]);
  await sale({ date: d(2), channel: 'online', platform: 'WhatsApp', customerName: 'Sofía R.', paymentMethod: 'Mercado Pago' }, [await item(silla, '2')]);
  await sale({ date: d(0), channel: 'presencial', paymentMethod: 'Débito' }, [await v(cojin, '2', 'alm-salvia', 'Rosado')]);
  // Pedido confirmado con seña, envío a domicilio y saldo pendiente
  await sale(
    {
      date: d(1),
      channel: 'online',
      platform: 'Facebook',
      customerId: estudio.id,
      customerName: estudio.name,
      paymentMethod: 'Transferencia',
      status: 'confirmado',
      shippingCharged: '3500',
      payments: [{ id: newId(), date: d(1), amount: '30000', method: 'Transferencia', note: 'Seña' }],
      delivery: { mode: 'envio', address: 'Av. Corrientes 1234, CABA', date: d(-3), internalCost: '2400', internalNote: '8,5 km ida y vuelta en Auto · 51 min' },
    },
    [await v(cojin, '2', 'alm-terracota', 'Topo'), await item(banco, '1'), await v(mesa, '1', 'sab-gris-queen', 'Gris · Queen'), await item(silla, '1')],
  );
  // Orden de «Productos destacados» en Inicio (como el diseño): el último tocado va primero.
  for (const p of [difusor, silla, lampara, cojin, banco, mesa]) {
    await putRecord('products', await fresh(p));
    await new Promise((r) => setTimeout(r, 4));
  }
}
