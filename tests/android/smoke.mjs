// Conecta Playwright por CDP (socket de depuración del WebView, reenviado con adb) al WebView real de la
// app Android y verifica los flujos principales.
// Las capturas se toman con `adb screencap` (pantalla real del emulador, incluida la UI nativa).
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const [phase, out] = process.argv.slice(2);
const closeSystemDialogs = () => {
  try {
    execFileSync('adb', ['shell', 'am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS'], { stdio: 'ignore' });
  } catch {
    // sin permiso o sin cartel: se sigue igual
  }
};
// (No en la foto del selector para compartir: ese selector también es un cartel del sistema.)
const shot = (name) => (name.includes('sharesheet') || closeSystemDialogs(), writeFileSync(`${out}/android-${name}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 })));
// Clics como eventos DOM: el cálculo de viewport de Playwright sobre el WebView de Android es
// inestable justo tras el arranque ("element is outside of the viewport"); se prueba la app, no el hit-testing.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const assert = (c, m) => {
  if (!c) throw new Error(`FALLO: ${m}`);
  console.log(`✓ ${m}`);
};

const PKG = 'app.quotemaker.mobile';
const adb = (...args) => execFileSync('adb', args).toString().trim();
/** Promesa con tope: una espera sin respuesta se vuelve un error con nombre, nunca una traba. */
const within = (promise, ms, what) =>
  Promise.race([promise, sleep(ms).then(() => Promise.reject(new Error(`sin respuesta en ${ms / 1000} s: ${what}`)))]);

/*
 * Por qué hace falta elegir la página.
 *
 * Justo después del arranque del emulador, Android sigue aplicando cambios del sistema (overlays de
 * la barra de navegación, apps que se actualizan). Si la app abre en ese momento, Android RELANZA la
 * actividad: se crea un WebView nuevo y el viejo queda vivo un rato, separado de la pantalla (mide
 * 0×0 px) hasta que se destruye. Los dos WebView comparten el mismo socket de depuración, y
 * `webView.page()` de la API _android de Playwright devuelve siempre la primera página: la vieja.
 * Así la prueba manejaba una página invisible que (1) mide 0 px de ancho y «desborda», o (2) se
 * cierra sola más tarde, en cualquier paso. Por eso se toma el contexto del socket y se elige la
 * página que de verdad está en pantalla (visible y con ancho), y se vuelve a elegir si deja de estarlo.
 *
 * La conexión se hace a mano (pid de la app → socket → `adb forward` → CDP) en lugar de con
 * `device.webView()`: esa API descubre los WebView sondeando `ps` y, si un sondeo falla una vez o lee
 * el proceso antes de que tenga nombre, deja de verlo para siempre (así se colgaba la fase 2).
 */
/**
 * Android también puede cerrar el proceso entero de la app en medio de la prueba: en el emulador recién
 * arrancado, Google Play Services se reinicia y Android cierra las apps que usan su proveedor de
 * fuentes (el WebView lo usa). Se ve en el registro como «depends on provider …FontsProvider in dying
 * proc com.google.android.gms.persistent». En ese caso se vuelve a abrir la app enseguida.
 */
class AppNotRunning extends Error {}
let browser = null;
let context = null;
let page = null;
let forwarded = null;
/** Conecta por CDP al socket de depuración del proceso actual de la app. Cada paso falla con su motivo. */
async function connect() {
  let pid = '';
  try {
    pid = adb('shell', 'pidof', PKG).split(/\s+/)[0];
  } catch {
    // pidof sale con error si no hay proceso.
  }
  if (!pid) throw new AppNotRunning('la app no está abierta');
  const socket = `webview_devtools_remote_${pid}`;
  if (!adb('shell', 'cat', '/proc/net/unix').includes(`@${socket}`)) throw new Error(`el WebView (pid ${pid}) todavía no abrió su socket de depuración`);
  if (forwarded) execFileSync('adb', ['forward', '--remove', `tcp:${forwarded}`], { stdio: 'ignore' });
  forwarded = adb('forward', 'tcp:0', `localabstract:${socket}`);
  let ws = `ws://127.0.0.1:${forwarded}/devtools/browser`;
  try {
    const version = await within(fetch(`http://127.0.0.1:${forwarded}/json/version`).then((r) => r.json()), 10_000, '/json/version');
    if (version.webSocketDebuggerUrl) ws = version.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, `ws://127.0.0.1:${forwarded}`);
  } catch {
    // Sin /json/version: el WebView igual atiende el CDP del navegador en /devtools/browser.
  }
  const b = await within(chromium.connectOverCDP(ws, { isWebView: true, noDefaults: true }), 30_000, 'conectar por CDP');
  b.on('disconnected', () => {
    if (browser === b) {
      browser = null;
      context = null;
    }
  });
  browser = b;
  context = b.contexts()[0];
  if (!context) throw new Error('el WebView no expuso ningún contexto');
}
/** En pantalla = visible y con ancho. El WebView viejo de una actividad relanzada mide 0×0 px. */
const isLive = async (p) => {
  try {
    return await within(p.evaluate(() => document.visibilityState === 'visible' && innerWidth > 0), 5_000, 'evaluate');
  } catch {
    return false;
  }
};
async function attach() {
  const deadline = Date.now() + 90_000;
  let last = null;
  for (let i = 1; Date.now() < deadline; i++) {
    try {
      if (!context) await connect();
      const pages = context.pages();
      for (const p of pages) {
        if (await isLive(p)) {
          if (pages.length > 1) console.log(`El WebView tiene ${pages.length} páginas (Android relanzó la actividad): se usa la que está en pantalla.`);
          await p.waitForSelector('#page-title', { timeout: 30_000 });
          return p;
        }
      }
      last = new Error(`ninguna de las ${pages.length} páginas del WebView está en pantalla`);
    } catch (e) {
      last = e;
      // Conexión nueva en el próximo intento (la vieja puede ser de un proceso o socket que ya no está).
      const b = browser;
      browser = null;
      context = null;
      b?.close().catch(() => {});
    }
    if (last instanceof AppNotRunning) {
      console.log('La app no estaba abierta (Android la cerró): se vuelve a abrir.');
      execFileSync('adb', ['shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`], { stdio: 'ignore' });
    } else if (i % 5 === 0) {
      console.log(`Buscando el WebView en pantalla: ${String(last).split('\n')[0]}`);
      execFileSync('adb', ['shell', 'am', 'start', '-n', `${PKG}/.MainActivity`]);
    }
    await sleep(2000);
  }
  throw last;
}
page = await attach();
/** Datos para entender un fallo: tamaño real del WebView, foco de ventanas y sockets de depuración. */
async function diag(where) {
  const sh = (args) => {
    try {
      return execFileSync('adb', ['shell', ...args]).toString().trim();
    } catch (e) {
      return `(error: ${String(e).split('\n')[0]})`;
    }
  };
  let metrics = '(sin página)';
  try {
    metrics = JSON.stringify(
      await Promise.race([
        page.evaluate(() => ({
          url: location.href,
          visible: document.visibilityState,
          inner: [innerWidth, innerHeight],
          client: [document.documentElement.clientWidth, document.documentElement.clientHeight],
          scrollW: document.documentElement.scrollWidth,
          vv: visualViewport ? [visualViewport.width, visualViewport.height, visualViewport.scale] : null,
          dpr: devicePixelRatio,
          screen: [screen.width, screen.height],
          focus: document.activeElement?.tagName,
        })),
        sleep(5000).then(() => '(evaluate sin respuesta en 5 s)'),
      ]),
    );
  } catch (e) {
    metrics = `(error: ${String(e).split('\n')[0]})`;
  }
  console.log(`[diag ${new Date().toISOString()}] ${where}: ${metrics}`);
  console.log(`[diag] ventana: ${sh(['dumpsys', 'window']).split('\n').filter((l) => /mCurrentFocus|mFocusedApp/.test(l)).join(' | ')}`);
  console.log(`[diag] sockets: ${sh(['cat', '/proc/net/unix']).split('\n').filter((l) => /devtools_remote/.test(l)).map((l) => l.trim().split(/\s+/).pop()).join(' ')}`);
}
class StalePage extends Error {}
const isStale = (e) => e instanceof StalePage || /has been closed|Target page, context or browser has been closed/.test(String(e));
/** Si la página dejó de estar en pantalla (Android relanzó la actividad), toma la nueva. */
const ensurePage = async () => {
  if (await isLive(page)) return;
  console.log('La página ya no está en pantalla (Android relanzó la actividad): se toma la nueva.');
  await diag('página fuera de pantalla');
  page = await attach();
};
/**
 * Ejecuta fn como una unidad sobre la página en pantalla. Si en el medio Android relanza la actividad
 * (la página se cierra o queda fuera de pantalla), se toma la página nueva y se repite la unidad una vez.
 * Un error de la app (un desborde real, un texto que falta) no se repite: falla.
 */
async function withPage(fn) {
  await ensurePage();
  try {
    return await fn();
  } catch (e) {
    if (!isStale(e)) throw e;
    console.log(`La página dejó de estar en pantalla durante el paso: ${String(e).split('\n')[0]}`);
    await diag('página cerrada');
    page = await attach();
    return fn();
  }
}
/**
 * Espera a que la pantalla esté realmente pintada antes de una captura: título presente (y con el
 * texto esperado, si se indica), sin «Cargando…» y dos cuadros dibujados. El compositor del emulador
 * puede ir detrás del DOM, por eso queda además una pausa corta.
 */
const settle = async (title) => {
  await page.waitForFunction(
    (src) => {
      const t = document.querySelector('#page-title');
      if (!t || (src && !new RegExp(src).test(t.textContent ?? ''))) return false;
      return !/Cargando…/.test(document.body.innerText);
    },
    title ? title.source : null,
    { timeout: 30_000 },
  );
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await sleep(700);
};
const go = (hash) => withPage(() => goOnce(hash));
const goOnce = async (hash) => {
  const prev = await page.evaluate(() => document.querySelector('#page-title')?.textContent ?? '');
  await page.evaluate((h) => (location.hash = h), hash);
  await page.waitForFunction((h) => location.hash === h, hash);
  // Espera a que se monte la pantalla NUEVA (el título anterior sigue en el DOM durante la transición).
  await page
    // (y no la pantalla «Cargando…» mientras baja el código de la pantalla, que no tiene título).
    .waitForFunction(
      (p) => {
        const t = document.querySelector('#page-title')?.textContent ?? '';
        return t !== '' && t !== p;
      },
      prev,
      { timeout: 8_000 },
    )
    .catch(() => {}); // misma pantalla (mismo título): no hay cambio que esperar
  await settle();
};
/** Desborde horizontal persistente: se mide hasta 3 veces; uno transitorio (reflow) no cuenta, uno real sí. */
const noOverflow = async (where) => {
  // Un WebView de 0 px de ancho no es la app desbordando: es la página vieja, fuera de pantalla.
  if (!(await isLive(page))) throw new StalePage(`la página quedó fuera de pantalla en ${where}`);
  let o = 0;
  for (let i = 0; i < 3; i++) {
    o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (o <= 1) break;
    await sleep(700);
  }
  if (o > 1) {
    const culprits = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      return [...document.querySelectorAll('body *')]
        .filter((e) => e.getBoundingClientRect().right > vw + 1)
        .slice(0, 5)
        .map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} (${Math.round(e.getBoundingClientRect().right)}px)`);
    });
    console.log(`Elementos que desbordan en ${where}: ${culprits.join(' | ')}`);
    await diag(`desborde en ${where}`);
  }
  assert(o <= 1, `sin scroll horizontal en ${where} (${o}px)`);
};

if (phase === 'phase1') {
  assert((await page.evaluate(() => navigator.userAgent)).includes('Android'), 'se ejecuta dentro del WebView de Android');
  assert(await page.evaluate(() => !!window.Capacitor?.isNativePlatform?.()), 'Capacitor reporta plataforma nativa');
  // Bienvenida → datos de ejemplo. Retomable: si Android relanza la actividad en el medio, la app
  // vuelve a abrir y este paso sigue desde donde haya quedado (los datos ya guardados se conservan).
  await withPage(async () => {
    const comenzar = page.getByRole('button', { name: 'Comenzar' });
    const ejemplo = page.getByRole('button', { name: 'Probar con datos de ejemplo' });
    const hola = page.getByRole('heading', { name: 'Hola, Taller Aurora' });
    await comenzar.or(ejemplo).or(hola).first().waitFor({ timeout: 30_000 });
    if (await comenzar.isVisible()) {
      shot('00-bienvenida');
      await comenzar.dispatchEvent('click');
      await ejemplo.or(hola).first().waitFor({ timeout: 30_000 });
    }
    if (await ejemplo.isVisible()) {
      shot('01-inicio-vacio');
      await ejemplo.dispatchEvent('click');
    }
    await hola.waitFor({ timeout: 30_000 });
    await page.getByRole('heading', { name: 'Primeros pasos' }).waitFor({ state: 'detached', timeout: 60_000 });
    await sleep(800);
    shot('02-inicio');
  });
  for (const [hash, name] of [
    ['#/productos', '03-productos'],
    ['#/costos/compras', '04-compras'],
    ['#/costos/gastos', '05-gastos'],
    ['#/costos/calculadora', '06-calculadora'],
    ['#/presupuestos', '07-presupuestos'],
    ['#/clientes', '08-clientes'],
    ['#/estadisticas', '09-estadisticas'],
    ['#/mas', '10-mas'],
    ['#/ventas', '16-ventas'],
    ['#/stock', '17-stock'],
    ['#/gastos', '18-panel-gastos'],
  ]) {
    // Navegar + medir como una unidad: si Android recrea el WebView en el medio, se reconecta y se repite.
    await withPage(async () => {
      await goOnce(hash);
      await noOverflow(hash);
    });
    shot(name);
  }
  // Presupuesto → documento como una unidad: si Android recrea el WebView en el medio, se repite entero.
  await withPage(async () => {
    await goOnce('#/presupuestos');
    await page.getByRole('link', { name: /Estudio Norte/ }).dispatchEvent('click');
    await page.waitForSelector('[data-testid="quote-total"]');
    await settle(/^Presupuesto /);
    shot('11-presupuesto');
    await page.getByRole('button', { name: 'PDF y WhatsApp' }).dispatchEvent('click');
    await page.getByRole('article').waitFor();
    await settle(/^Documento /);
    shot('12-documento');
  });
  // PDF real generado en el dispositivo y entregado al Sharesheet nativo de Android
  await page.getByRole('button', { name: 'Compartir PDF' }).dispatchEvent('click');
  let top = '';
  const chooser = /ChooserActivity|ResolverActivity|intentresolver/i;
  for (let i = 0; i < 30 && !chooser.test(top); i++) {
    await sleep(500);
    const acts = execFileSync('adb', ['shell', 'dumpsys', 'activity', 'activities']).toString();
    top = (acts.match(/(topResumedActivity|mResumedActivity|ResumedActivity)[^\n]*/g) ?? []).join(' | ');
  }
  console.log(`Actividad en primer plano: ${top}`);
  await sleep(2500); // dejar que el selector termine de dibujarse
  shot('13-sharesheet-pdf');
  assert(chooser.test(top), 'se abrió el selector nativo de Android para compartir el PDF');
  execFileSync('adb', ['shell', 'input', 'keyevent', 'KEYCODE_BACK']);
  await sleep(1500);
  const cached = execFileSync('adb', ['shell', 'run-as', 'app.quotemaker.mobile', 'ls', '-l', 'cache']).toString();
  console.log(cached);
  assert(/Presupuesto-TA-00001\.pdf/.test(cached), 'el PDF existe en la caché privada con nombre sin datos sensibles');
  const size = Number(cached.match(/\s(\d+)\s+\S+\s+\S+\s+Presupuesto-TA-00001\.pdf/)?.[1] ?? 0);
  assert(size > 1000, `el PDF tiene contenido (${size} bytes)`);
  const pdfBytes = execFileSync('adb', ['exec-out', 'run-as', 'app.quotemaker.mobile', 'cat', 'cache/Presupuesto-TA-00001.pdf'], { maxBuffer: 32 * 1024 * 1024 });
  writeFileSync(`${out}/android-presupuesto.pdf`, pdfBytes);
  // El PDF generado EN el dispositivo tampoco filtra datos internos
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await getDocument({ data: new Uint8Array(pdfBytes), isEvalSupported: false }).promise;
  let text = '';
  for (let i = 1; i <= pdf.numPages; i++) text += (await (await pdf.getPage(i)).getTextContent()).items.map((it) => it.str ?? '').join(' ');
  const meta = JSON.stringify((await pdf.getMetadata()).info).toLowerCase();
  assert(text.includes('Estudio Norte Arquitectura') && text.includes('TOTAL'), 'el PDF generado en Android tiene el contenido comercial');
  for (const f of ['costo', 'margen', 'markup', 'ganancia', 'proveedor', 'maderera', 'combustible', 'peaje', 'paga a 30']) {
    assert(!text.toLowerCase().includes(f) && !meta.includes(f), `el PDF generado en Android no contiene "${f}"`);
  }
  // Al volver del selector nativo, Android puede recrear la actividad (y el WebView): reconectar.
  await ensurePage();
  // Tema como una unidad: Android puede recrear el WebView unos segundos después de volver del
  // selector, aun con la página ya reconectada; en ese caso se repite entero.
  await withPage(async () => {
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await goOnce('#/personalizacion');
    await page.getByText('Oscuro', { exact: true }).dispatchEvent('click');
    await sleep(600);
    shot('14-personalizacion-oscuro');
    await page.getByText('Claro', { exact: true }).dispatchEvent('click');
    await goOnce('#/');
  });
}

if (phase === 'phase2') {
  await withPage(() => page.getByRole('heading', { name: 'Hola, Taller Aurora' }).waitFor({ timeout: 30_000 }));
  console.log('✓ los datos persisten tras cerrar y reabrir la app (IndexedDB en el dispositivo)');
  const n = await withPage(async () => {
    await go('#/presupuestos');
    await page.locator('ul.list > li').first().waitFor();
    return page.locator('ul.list > li').count();
  });
  assert(n === 4, `4 presupuestos persistidos (${n})`);
  const accepted = await withPage(() => page.getByRole('link', { name: /Estudio Norte/ }).innerText());
  assert(/Aceptado/.test(accepted), 'el estado manual "Aceptado" persiste');
  await withPage(async () => {
    await page.locator('#page-title').waitFor();
    await page.locator('ul.list > li').first().waitFor();
    await settle();
  });
  shot('15-presupuestos-tras-reinicio');
}
// La conexión CDP mantiene vivo el proceso de Node: se sale explícitamente (sin cerrar la app).
process.exit(0);
