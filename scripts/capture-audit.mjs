// Recorrido de revisión: saca una foto de CADA pantalla (compu y celular) con los datos de ejemplo
// y anota problemas que se pueden detectar solos (desbordes, errores de consola, avisos que quedan
// abiertos, recuadros de foco en el título, flechitas repetidas).
// No se versiona: el resultado queda en docs/media/auditoria (artefacto del flujo «Capturas y GIFs»).
// Requiere `npm run build` y `npm run preview` (puerto 4173). Uso: node scripts/capture-audit.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const BASE = process.env.QM_URL ?? 'http://localhost:4173';
const OUT = 'docs/media/auditoria';
rmSync(OUT, { recursive: true, force: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fresh(page) {
  await page.goto(BASE);
  await page.evaluate(async () => {
    localStorage.clear();
    await new Promise((res) => {
      const r = indexedDB.deleteDatabase('quotemaker');
      r.onsuccess = r.onerror = r.onblocked = () => res();
    });
  });
  await page.goto(BASE);
  await page.reload();
}
async function seed(page) {
  const start = page.getByRole('button', { name: 'Comenzar' });
  await start.waitFor({ timeout: 30000 });
  await start.click();
  await start.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Probar con datos de ejemplo' }).click();
  await page.getByRole('heading', { name: 'Hola, Taller Aurora' }).waitFor({ timeout: 30000 });
  await page.getByRole('heading', { name: 'Primeros pasos' }).waitFor({ state: 'detached', timeout: 30000 });
}

// Pantallas: [nombre de archivo, cómo llegar]. Un paso que falla se anota y se sigue.
const firstItem = (page) => page.locator('main a.list-item, main a.catalog-link, main a.card-link').first();
const STEPS = [
  ['inicio', (p) => go(p, '/')],
  ['productos', (p) => go(p, '/productos')],
  ['producto-detalle', async (p) => (await go(p, '/productos'), await clickNav(p, p.getByRole('link', { name: /Mesa de roble/ }).first()))],
  ['producto-nuevo', (p) => go(p, '/productos/nuevo')],
  ['compras', (p) => go(p, '/costos/compras')],
  ['compra-detalle', async (p) => (await go(p, '/costos/compras'), await clickNav(p, firstItem(p)))],
  ['gastos', (p) => go(p, '/costos/gastos')],
  ['gasto-detalle', async (p) => (await go(p, '/costos/gastos'), await clickNav(p, firstItem(p)))],
  ['gasto-nuevo', (p) => go(p, '/costos/gastos/nuevo')],
  ['calculadora', (p) => go(p, '/costos/calculadora')],
  ['presupuestos', (p) => go(p, '/presupuestos')],
  ['presupuesto-editor', async (p) => (await go(p, '/presupuestos'), await clickNav(p, firstItem(p)))],
  [
    'presupuesto-documento',
    async (p) => {
      await go(p, '/presupuestos');
      await clickNav(p, firstItem(p));
      await p.getByRole('button', { name: 'PDF y WhatsApp' }).click();
      await p.getByRole('article').waitFor();
      await sleep(400);
    },
  ],
  ['pedidos', (p) => go(p, '/ventas')],
  ['pedido-detalle', async (p) => (await go(p, '/ventas'), await clickNav(p, firstItem(p)))],
  ['venta-nueva', (p) => go(p, '/ventas/nueva')],
  ['clientes', (p) => go(p, '/clientes')],
  ['cliente-detalle', async (p) => (await go(p, '/clientes'), await clickNav(p, firstItem(p)))],
  ['cliente-nuevo', (p) => go(p, '/clientes/nuevo')],
  ['proveedores', (p) => go(p, '/proveedores')],
  ['proveedor-detalle', async (p) => (await go(p, '/proveedores'), await clickNav(p, firstItem(p)))],
  ['gastos-generales', (p) => go(p, '/gastos-generales')],
  ['gasto-general-detalle', async (p) => (await go(p, '/gastos-generales'), await clickNav(p, firstItem(p)))],
  ['categorias', (p) => go(p, '/categorias')],
  ['stock', (p) => go(p, '/stock')],
  ['panel-gastos', (p) => go(p, '/gastos')],
  ['envios', (p) => go(p, '/envios')],
  ['estadisticas', (p) => go(p, '/estadisticas')],
  ['mas', (p) => go(p, '/mas')],
  ['personalizacion', (p) => go(p, '/personalizacion')],
  ['configuracion', (p) => go(p, '/configuracion')],
  ['respaldo', (p) => go(p, '/respaldo')],
  ['nube', (p) => go(p, '/nube')],
  ['informacion', (p) => go(p, '/informacion')],
  ['no-encontrada', (p) => go(p, '/no-existe')],
];
async function go(page, hash) {
  await page.goto(`${BASE}/#${hash}`);
  await page.locator('#page-title').first().waitFor({ timeout: 15000 });
  await sleep(600);
}
async function clickNav(page, loc) {
  await loc.click();
  await page.locator('#page-title').first().waitFor({ timeout: 15000 });
  await sleep(600);
}

/** Problemas que se ven solos en la pantalla actual. */
async function inspect(page) {
  return page.evaluate(() => {
    const out = [];
    const vw = window.innerWidth;
    const doc = document.documentElement;
    if (doc.scrollWidth > vw + 1) out.push(`desborde horizontal: la página mide ${doc.scrollWidth}px y la pantalla ${vw}px`);
    const wide = [];
    for (const el of document.querySelectorAll('main *')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.right > vw + 1 && getComputedStyle(el).position !== 'fixed') {
        // sólo el elemento más externo que se sale
        if (!el.parentElement || el.parentElement.getBoundingClientRect().right <= vw + 1) wide.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} «${(el.textContent || '').trim().slice(0, 40)}»`);
      }
    }
    if (wide.length) out.push(`elementos que se salen por la derecha: ${wide.slice(0, 5).join(' | ')}`);
    const h1 = document.getElementById('page-title');
    if (h1 && document.activeElement === h1 && getComputedStyle(h1).outlineStyle !== 'none') out.push('el título muestra recuadro de foco');
    for (const a of document.querySelectorAll('a.list-item')) {
      if (/[›»>]\s*$/.test(a.textContent || '')) {
        out.push('flechita repetida en una fila de lista');
        break;
      }
    }
    // Textos cortados a mitad de palabra o tapados (texto más ancho que su caja sin elipsis)
    const clipped = [];
    for (const el of document.querySelectorAll('main h1, main h2, main h3, main .title, main .btn, main label, main .badge')) {
      const cs = getComputedStyle(el);
      if (el.scrollWidth > el.clientWidth + 2 && cs.overflow !== 'visible' && cs.textOverflow !== 'ellipsis') clipped.push(`«${(el.textContent || '').trim().slice(0, 40)}»`);
    }
    if (clipped.length) out.push(`textos cortados: ${clipped.slice(0, 5).join(' | ')}`);
    // Botones o enlaces demasiado chicos para el dedo (menos de 32 px), sólo en celular
    if (vw < 600) {
      const tiny = [];
      for (const el of document.querySelectorAll('main button, main a.btn, main [role=tab]')) {
        const r = el.getBoundingClientRect();
        if (r.width && r.height && (r.height < 32 || r.width < 32)) tiny.push(`«${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}» ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
      if (tiny.length) out.push(`botones chicos: ${tiny.slice(0, 6).join(' | ')}`);
    }
    // Elementos que tapan a otros: la barra de abajo sobre el último botón de la pantalla
    const nav = document.querySelector('.bottom-nav');
    if (nav && getComputedStyle(nav).display !== 'none') {
      const top = nav.getBoundingClientRect().top;
      const main = document.querySelector('main');
      const pad = main ? parseFloat(getComputedStyle(main).paddingBottom) : 0;
      if (pad < nav.getBoundingClientRect().height - 4) out.push(`la barra de abajo puede tapar el final (espacio abajo ${Math.round(pad)}px, barra ${Math.round(window.innerHeight - top)}px)`);
    }
    return out;
  });
}

const browser = await chromium.launch();
const report = {};
for (const [suffix, opts] of [
  ['escritorio', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }],
  ['movil', { ...devices['Pixel 7'], deviceScaleFactor: 1.5 }],
]) {
  const dir = `${OUT}/${suffix}`;
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ ...opts, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const snap = async (name, full = true) => {
    await page.locator('.toast').first().waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    await page.screenshot({ path: `${dir}/${name}.jpg`, fullPage: full, type: 'jpeg', quality: 82 });
  };
  const record = (name, issues) => {
    report[`${suffix}/${name}`] = issues;
    console.log(`${suffix}/${name}: ${issues.length ? issues.join(' · ') : 'ok'}`);
  };

  // Bienvenida (primera vez, antes de los datos de ejemplo)
  await fresh(page);
  await page.getByRole('button', { name: 'Comenzar' }).waitFor({ timeout: 30000 });
  await sleep(500);
  await snap('00-bienvenida', false);
  await seed(page);
  await sleep(500);
  await snap('00-inicio-recien-cargado', false);

  let i = 1;
  for (const [name, step] of STEPS) {
    const n = `${String(i++).padStart(2, '0')}-${name}`;
    errors.length = 0;
    try {
      await step(page);
      const issues = await inspect(page);
      if (errors.length) issues.push(`errores de consola: ${[...new Set(errors)].slice(0, 3).join(' | ')}`);
      await snap(n);
      record(n, issues);
    } catch (e) {
      record(n, [`no se pudo abrir: ${String(e.message || e).split('\n')[0]}`]);
    }
  }
  if (suffix === 'movil') {
    try {
      await go(page, '/');
      await page.locator('.topbar-menu').click();
      await page.locator('dialog.drawer[open]').waitFor();
      await sleep(400);
      await snap('90-menu-lateral', false);
      record('90-menu-lateral', []);
      await page.keyboard.press('Escape');
    } catch (e) {
      record('90-menu-lateral', [`no se pudo abrir: ${String(e.message || e).split('\n')[0]}`]);
    }
  }
  // Modo oscuro: algunas pantallas clave
  try {
    await go(page, '/personalizacion');
    await page.getByText('Oscuro', { exact: true }).click();
    await sleep(300);
    for (const [name, hash] of [
      ['95-oscuro-inicio', '/'],
      ['96-oscuro-pedidos', '/ventas'],
      ['97-oscuro-presupuestos', '/presupuestos'],
      ['98-oscuro-mas', '/mas'],
    ]) {
      await go(page, hash);
      const issues = await inspect(page);
      await snap(name, false);
      record(name, issues);
    }
  } catch (e) {
    record('95-oscuro', [`no se pudo: ${String(e.message || e).split('\n')[0]}`]);
  }
  await ctx.close();
}
await browser.close();
writeFileSync(`${OUT}/informe.json`, JSON.stringify(report, null, 2));
const bad = Object.entries(report).filter(([, v]) => v.length);
console.log(`\n${bad.length} pantallas con algo para mirar de ${Object.keys(report).length}`);
