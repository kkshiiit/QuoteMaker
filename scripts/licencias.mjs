/**
 * Arma public/licencias.txt: las licencias de todo lo ajeno que viaja dentro de la app
 * (librerías de npm, crates del núcleo Rust y letras). Correrlo al sumar o actualizar una dependencia:
 *   npm run licencias
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';

const ES_LICENCIA = /^(licen[cs]e|copying|notice|ofl)/i;
const textos = new Map(); // texto de la licencia → a qué pertenece
const faltan = [];

function sumar(nombre, tipo, carpeta) {
  const archivos = readdirSync(carpeta).filter((f) => ES_LICENCIA.test(f)).sort();
  if (!archivos.length) return faltan.push(`${nombre} (${tipo})`);
  for (const f of archivos) {
    const texto = readFileSync(join(carpeta, f), 'utf8').replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim();
    if (!textos.has(texto)) textos.set(texto, new Set());
    textos.get(texto).add(`${nombre} (${tipo})`);
  }
}

// npm: solo lo que se usa en la app, no las herramientas de desarrollo.
const carpetas = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { encoding: 'utf8' }).trim().split('\n').slice(1);
for (const c of [...new Set(carpetas)].filter(existsSync)) {
  const p = JSON.parse(readFileSync(join(c, 'package.json'), 'utf8'));
  sumar(`${p.name} ${p.version}`, p.license ?? 'ver texto', c);
}

// Rust: lo que se compila a WebAssembly.
const meta = JSON.parse(
  execFileSync('cargo', ['metadata', '--format-version=1', '--locked', '--features=wasm', '--filter-platform=wasm32-unknown-unknown', '--manifest-path=crates/qm-core/Cargo.toml'], { encoding: 'utf8', maxBuffer: 1 << 28 }),
);
const nodos = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
const vistos = new Set();
const cola = [meta.resolve.root];
while (cola.length) {
  const id = cola.pop();
  if (vistos.has(id)) continue;
  vistos.add(id);
  for (const d of nodos.get(id).deps) if (d.dep_kinds.some((k) => k.kind === null)) cola.push(d.pkg);
}
for (const p of meta.packages) if (vistos.has(p.id) && p.source) sumar(`${p.name} ${p.version}`, p.license, dirname(p.manifest_path));

for (const [nombre, archivo] of [
  ['Inter', 'OFL-Inter.txt'],
  ['Cormorant Garamond', 'OFL-Cormorant-Garamond.txt'],
]) {
  textos.set(readFileSync(join('src/ui/fonts', archivo), 'utf8').trim(), new Set([`Letra ${nombre} (OFL-1.1)`]));
}

const raya = '='.repeat(24); // corta, para que entre en el celular
const bloques = [...textos].map(([t, de]) => [[...de].sort((a, b) => a.localeCompare(b)), t]).sort((a, b) => a[0][0].localeCompare(b[0][0]));
let salida = `QuoteMaker: licencias de terceros\n\nQuoteMaker es de código abierto (licencia MIT) y usa el trabajo de estos proyectos.\nCada bloque dice a qué pertenece y trae su licencia completa.\n`;
if (faltan.length) salida += `\nSin archivo de licencia en su paquete (se indica la que declaran):\n${faltan.sort().map((f) => `- ${f}`).join('\n')}\n`;
for (const [de, t] of bloques) salida += `\n${raya}\n${de.join('\n')}\n${raya}\n\n${t}\n`;
writeFileSync('public/licencias.txt', salida);
console.log(`public/licencias.txt: ${bloques.length} licencias, ${bloques.reduce((n, b) => n + b[0].length, 0)} componentes, ${faltan.length} sin archivo${faltan.length ? `: ${faltan.join(', ')}` : ''}`);
