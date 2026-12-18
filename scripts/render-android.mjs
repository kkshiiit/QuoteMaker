// Genera íconos (mipmap) y splash de Android desde el sello de la familia Shitakoi
// (docs/brand/shitakoi). Uso: node scripts/render-android.mjs
import { chromium } from 'playwright';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const RES = 'android/app/src/main/res';
const svg = (f) => readFileSync(`docs/brand/shitakoi/${f}`, 'utf8').replace(/<metadata>[\s\S]*?<\/metadata>/, '');
const sized = (s, w, h = w) => s.replace(/<svg [^>]*?(viewBox="[^"]*")[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" $1 width="${w}" height="${h}">`);
const icon = svg('icono-familia-claro.svg');
const seal = icon.replace('<rect width="108" height="108" fill="#f7f1e5"/>', '');
const fg = svg('ic_launcher_foreground.svg');
const mono = svg('ic_launcher_monochrome.svg');
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const browser = await chromium.launch();
const page = await browser.newPage();
async function render(html, w, h, out) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0">${html}</body></html>`);
  await page.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
}
for (const [d, k] of Object.entries(densities)) {
  const legacy = Math.round(48 * k);
  const big = Math.round(108 * k);
  const dir = `${RES}/mipmap-${d}`;
  await render(sized(icon, legacy), legacy, legacy, `${dir}/ic_launcher.png`);
  await render(`<div style="width:${legacy}px;height:${legacy}px;border-radius:50%;overflow:hidden">${sized(icon, legacy)}</div>`, legacy, legacy, `${dir}/ic_launcher_round.png`);
  // Capas adaptativas: el sello ya respeta la zona segura (66/108)
  await render(sized(fg, big), big, big, `${dir}/ic_launcher_foreground.png`);
  await render(sized(mono, big), big, big, `${dir}/ic_launcher_monochrome.png`);
}
// Splash: respeta el tamaño de cada archivo existente. Papel, sello y nombre.
for (const dir of readdirSync(RES).filter((x) => x.startsWith('drawable'))) {
  const f = `${RES}/${dir}/splash.png`;
  if (!existsSync(f)) continue;
  const [w, h] = execFileSync('identify', ['-format', '%w %h', f]).toString().split(' ').map(Number);
  const s = Math.round(Math.min(w, h) * 0.34);
  const font = Math.round(s * 0.24);
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(
    `<html><body style="margin:0;width:${w}px;height:${h}px;background:#f7f1e5;display:grid;place-items:center">` +
      `<div style="display:flex;flex-direction:column;align-items:center;gap:${Math.round(s * 0.12)}px">${sized(seal, s)}` +
      `<div style="font:700 ${font}px 'Noto Serif CJK JP',Georgia,serif;color:#151312">QuoteMaker</div></div></body></html>`,
  );
  await page.screenshot({ path: f, clip: { x: 0, y: 0, width: w, height: h } });
}
await browser.close();
console.log('android resources ok');
