/**
 * Temas: claro / oscuro / automático + paletas predefinidas + acento personalizado.
 * Los colores de acento se ajustan automáticamente para cumplir contraste WCAG AA (4.5:1)
 * sobre la superficie de cada modo.
 */
import type { Preferences } from '../../domain/types';

export type PaletteGroup = 'firma' | 'clasicos' | 'pasteles';

/**
 * Aspecto general de la app. «chediek» es el diseño rosa de Chediek Home (monograma CH);
 * «shitakoi» es el estilo de la familia Shitakoi 下恋 (papel, tinta y sello rojo, logo QM).
 */
export type Skin = 'chediek' | 'shitakoi';

export interface Palette {
  id: string;
  name: string;
  accent: string; // tono base
  group: PaletteGroup;
  /** Segundo tono para los brillos de fondo (estilo Spatial). */
  glow: string;
  /** Estilo general (logo y detalles). Sin valor = «chediek». */
  skin?: Skin;
  /** Acento para texto chico en modo oscuro (si no, se usa `glow`). */
  accentDark?: string;
  /**
   * Paleta de firma (Rosé): fondos y superficies propios y botones principales de
   * otro tono (marrón cacao en claro, rosa empolvado en oscuro), como en el diseño de referencia.
   */
  signature?: {
    light: { bg: string; surface: string; surface2: string; ink: string; muted: string; line: string; fill: string; soft: string; glow2: string };
    dark: { bg: string; surface: string; surface2: string; ink: string; muted: string; line: string; fill: string; soft: string; glow2: string };
  };
}

/**
 * Paletas curadas. Las clásicas son tonos profundos (botones con texto blanco); las «(+) Pasteles»
 * tiñen suavemente el fondo y usan el pastel como relleno de botones con texto oscuro. En todas,
 * el acento usado para texto e íconos se ajusta para cumplir contraste AA.
 */
export const PALETTES: Palette[] = [
  {
    id: 'chediek',
    name: 'Rosé',
    accent: '#9a5b55',
    glow: '#e7b9b1',
    group: 'firma',
    signature: {
      // Colores tomados del diseño de referencia (rosa empolvado, vidrio claro, botones cacao).
      light: { bg: '#f1e6e2', surface: '#fbf4f2', surface2: '#f4e8e5', ink: '#2b2321', muted: '#6b5c58', line: '#e8d8d3', fill: '#3b302c', soft: '#ebcfc8', glow2: '#f8ece8' },
      dark: { bg: '#1b1615', surface: '#251f1e', surface2: '#2f2726', ink: '#f4ebe7', muted: '#bfaca6', line: '#3d3331', fill: '#e6c1b9', soft: '#4a3532', glow2: '#5a3d39' },
    },
  },
  {
    id: 'arena-ch',
    name: 'Arena y cacao',
    accent: '#7f6038',
    glow: '#dcc7a6',
    group: 'firma',
    signature: {
      light: { bg: '#ede5da', surface: '#faf6f0', surface2: '#f2eadf', ink: '#2d2722', muted: '#665a4d', line: '#e0d4c4', fill: '#3b322a', soft: '#e8dac5', glow2: '#f4ebdd' },
      dark: { bg: '#1a1714', surface: '#24201c', surface2: '#2e2924', ink: '#f3ece3', muted: '#bcae9c', line: '#3b342d', fill: '#e3cfae', soft: '#463a2b', glow2: '#55452f' },
    },
  },
  {
    id: 'salvia-ch',
    name: 'Salvia',
    accent: '#4f6b45',
    glow: '#a9bd9b',
    group: 'firma',
    signature: {
      light: { bg: '#e3e8de', surface: '#f7f9f4', surface2: '#ecf0e6', ink: '#232a22', muted: '#566151', line: '#d3dccb', fill: '#2f3a2c', soft: '#d6e2cc', glow2: '#eef3e7' },
      dark: { bg: '#151915', surface: '#1e241d', surface2: '#283027', ink: '#e9efe5', muted: '#a9b8a3', line: '#343e32', fill: '#b9cfaa', soft: '#33432f', glow2: '#3a4a35' },
    },
  },
  {
    id: 'lavanda-ch',
    name: 'Glicina',
    accent: '#6b569a',
    glow: '#c6b5e6',
    group: 'firma',
    signature: {
      light: { bg: '#e7e2ee', surface: '#f9f7fc', surface2: '#efeaf5', ink: '#29243a', muted: '#5f5778', line: '#dad2e6', fill: '#352e48', soft: '#e0d6f0', glow2: '#f2edf8' },
      dark: { bg: '#18151f', surface: '#211d2b', surface2: '#2a2536', ink: '#eeeaf6', muted: '#b4abc8', line: '#383146', fill: '#cdbef0', soft: '#3d3352', glow2: '#463b5e' },
    },
  },
  {
    id: 'shitakoi',
    name: 'Shitakoi',
    accent: '#b81d33',
    accentDark: '#ff616d',
    glow: '#f1c9a6',
    group: 'firma',
    skin: 'shitakoi',
    // Paleta de la familia Shitakoi 下恋 (docs/LEYES-UX.md): papel, tinta y sello rojo.
    signature: {
      light: { bg: '#f7f1e5', surface: '#fffbf3', surface2: '#efe6d6', ink: '#1b1b1b', muted: '#5c554c', line: '#e2d7c4', fill: '#d7263d', soft: '#f5dcd5', glow2: '#f4e8d2' },
      dark: { bg: '#151312', surface: '#1f1c1a', surface2: '#29251f', ink: '#f3ece0', muted: '#b5aa9b', line: '#3a342e', fill: '#d7263d', soft: '#45201f', glow2: '#3a2b20' },
    },
  },
  { id: 'bosque', name: 'Bosque', accent: '#1f6f43', glow: '#7cc6a0', group: 'clasicos' },
  { id: 'oceano', name: 'Océano', accent: '#1d5fa8', glow: '#79b4f0', group: 'clasicos' },
  { id: 'terracota', name: 'Terracota', accent: '#b4532a', glow: '#f2a57b', group: 'clasicos' },
  { id: 'ciruela', name: 'Ciruela', accent: '#7a3d8f', glow: '#d39be6', group: 'clasicos' },
  { id: 'grafito', name: 'Grafito', accent: '#3f4752', glow: '#9aa7b8', group: 'clasicos' },
  { id: 'arena', name: 'Arena', accent: '#8a6324', glow: '#e9c98c', group: 'clasicos' },
  { id: 'indigo', name: 'Índigo', accent: '#4338ca', glow: '#a5b4fc', group: 'clasicos' },
  { id: 'petroleo', name: 'Petróleo', accent: '#0f6e75', glow: '#7fd4d9', group: 'clasicos' },
  { id: 'vino', name: 'Vino', accent: '#8e2846', glow: '#f09ab3', group: 'clasicos' },
  { id: 'menta', name: 'Menta', accent: '#9be3c4', glow: '#c9f2df', group: 'pasteles' },
  { id: 'lavanda', name: 'Lavanda', accent: '#c7b8f5', glow: '#e6ddff', group: 'pasteles' },
  { id: 'durazno', name: 'Durazno', accent: '#ffc7a8', glow: '#ffe3d1', group: 'pasteles' },
  { id: 'celeste', name: 'Celeste', accent: '#a8d8f5', glow: '#d6eefc', group: 'pasteles' },
  { id: 'rosa', name: 'Rosa', accent: '#f6b8d1', glow: '#fde0ec', group: 'pasteles' },
  { id: 'limon', name: 'Limón', accent: '#f1e58f', glow: '#fbf5c8', group: 'pasteles' },
];

export const PALETTE_GROUP_LABELS: Record<PaletteGroup, string> = {
  firma: 'De la casa',
  clasicos: 'Clásicos',
  pasteles: '(+) Pasteles',
};

type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
}

function channel(c: number) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(rgb: RGB): number {
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

export function contrastRatio(a: string, b: string): number {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  if (!ra || !rb) return 1;
  const [l1, l2] = [luminance(ra), luminance(rb)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Oscurece (o aclara) el color hasta lograr el contraste pedido contra `bg`. */
export function ensureContrast(fg: string, bg: string, min = 4.5): string {
  const f = hexToRgb(fg);
  const b = hexToRgb(bg);
  if (!f || !b) return fg;
  if (contrastRatio(fg, bg) >= min) return fg;
  const target: RGB = luminance(b) > 0.5 ? [0, 0, 0] : [255, 255, 255];
  for (let t = 0.05; t <= 1; t += 0.05) {
    const c = rgbToHex(mix(f, target, t));
    if (contrastRatio(c, bg) >= min) return c;
  }
  return rgbToHex(target);
}

export const SURFACES = {
  light: { bg: '#f6f5f1', surface: '#ffffff', surface2: '#efeee9', ink: '#1b1c1e', muted: '#5c5f66', line: '#dddbd3' },
  dark: { bg: '#121314', surface: '#1b1d1f', surface2: '#24272a', ink: '#ecebe7', muted: '#a8abb1', line: '#33373b' },
} as const;

export interface ResolvedTheme {
  mode: 'light' | 'dark';
  skin: Skin;
  pastel: boolean;
  vars: Record<string, string>;
}

const rgba = (hex: string, a: number) => {
  const c = hexToRgb(hex)!;
  return `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])} / ${a})`;
};

export function skinOf(prefs: Pick<Preferences, 'paletteId' | 'customAccent'>): Skin {
  return (!prefs.customAccent && findPalette(prefs.paletteId).skin) || 'chediek';
}

export function findPalette(id: string): Palette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0]!;
}

export function resolveTheme(prefs: Pick<Preferences, 'themeMode' | 'paletteId' | 'customAccent'>, systemDark: boolean): ResolvedTheme {
  const mode = prefs.themeMode === 'system' ? (systemDark ? 'dark' : 'light') : prefs.themeMode;
  const custom = prefs.customAccent && hexToRgb(prefs.customAccent) ? prefs.customAccent : null;
  const palette = findPalette(prefs.paletteId);
  const base = custom ?? palette.accent;
  const baseRgb = hexToRgb(base)!;
  // Un color propio muy claro se trata como pastel (relleno claro con texto oscuro).
  const pastel = custom ? luminance(baseRgb) > 0.55 : palette.group === 'pasteles';
  const glow = custom ? rgbToHex(mix(baseRgb, [255, 255, 255], 0.45)) : palette.glow;

  const skin: Skin = (!custom && palette.skin) || 'chediek';
  const sig = !custom ? palette.signature?.[mode] : undefined;
  if (sig) {
    const accentSig = ensureContrast(mode === 'light' ? base : (palette.accentDark ?? palette.glow), sig.surface, 4.5);
    const onFill = contrastRatio('#111111', sig.fill) >= contrastRatio('#ffffff', sig.fill) ? '#1e1716' : '#ffffff';
    return {
      mode,
      skin,
      pastel: false,
      vars: {
        '--bg': sig.bg,
        '--surface': sig.surface,
        '--surface-2': sig.surface2,
        '--ink': sig.ink,
        '--muted': sig.muted,
        '--line': sig.line,
        '--accent': accentSig,
        '--on-accent': contrastRatio('#ffffff', accentSig) >= 4.5 ? '#ffffff' : '#1e1716',
        '--accent-fill': sig.fill,
        '--on-accent-fill': onFill,
        '--accent-soft': sig.soft,
        '--accent-ink': ensureContrast(sig.ink, sig.soft, 4.5),
        '--glass': rgba(sig.surface, mode === 'light' ? 0.74 : 0.72),
        '--glass-strong': rgba(sig.surface, mode === 'light' ? 0.9 : 0.88),
        '--glass-border': mode === 'light' ? 'rgb(255 255 255 / 0.8)' : 'rgb(255 255 255 / 0.08)',
        '--glow-1': rgba(palette.glow, mode === 'light' ? 0.55 : 0.16),
        '--glow-2': rgba(sig.glow2, mode === 'light' ? 0.6 : 0.3),
      },
    };
  }
  const s0 = SURFACES[mode];
  const tint = (hex: string, t: number) => rgbToHex(mix(baseRgb, hexToRgb(hex)!, t));
  // Pasteles: fondo y superficies apenas teñidos del color elegido.
  const s = pastel
    ? mode === 'light'
      ? { ...s0, bg: tint('#ffffff', 0.8), surface2: tint('#ffffff', 0.88), line: tint('#d4d2cb', 0.75) }
      : { ...s0, bg: tint('#101112', 0.93), surface2: tint('#24272a', 0.9), line: tint('#33373b', 0.88) }
    : s0;

  const accent = ensureContrast(base, s.surface, 4.5); // texto/íconos de acento sobre superficie
  const accentRgb = hexToRgb(accent)!;
  const onAccent = contrastRatio('#ffffff', accent) >= 4.5 ? '#ffffff' : '#111111';
  // Relleno de botones: en pasteles, el pastel tal cual con texto oscuro; en clásicos, el acento.
  const fill = pastel ? base : accent;
  const onFill = contrastRatio('#111111', fill) >= contrastRatio('#ffffff', fill) ? '#111111' : '#ffffff';
  const soft = rgbToHex(mix(pastel ? baseRgb : accentRgb, hexToRgb(s.surface)!, mode === 'light' ? (pastel ? 0.55 : 0.88) : 0.78));
  return {
    mode,
    skin,
    pastel,
    vars: {
      '--bg': s.bg,
      '--surface': s.surface,
      '--surface-2': s.surface2,
      '--ink': s.ink,
      '--muted': s.muted,
      '--line': s.line,
      '--accent': accent,
      '--on-accent': onAccent,
      '--accent-fill': fill,
      '--on-accent-fill': onFill,
      '--accent-soft': soft,
      '--accent-ink': ensureContrast(accent, soft, 4.5),
      // Estilo Spatial: vidrio translúcido, bordes de luz y brillos de fondo.
      '--glass': rgba(s.surface, mode === 'light' ? 0.78 : 0.7),
      '--glass-strong': rgba(s.surface, mode === 'light' ? 0.92 : 0.86),
      '--glass-border': mode === 'light' ? 'rgb(255 255 255 / 0.75)' : 'rgb(255 255 255 / 0.09)',
      '--glow-1': rgba(pastel ? base : glow, mode === 'light' ? 0.38 : 0.2),
      '--glow-2': rgba(glow, mode === 'light' ? 0.3 : 0.14),
    },
  };
}

let animTimer: ReturnType<typeof setTimeout> | undefined;
export function applyTheme(t: ResolvedTheme, el: HTMLElement = document.documentElement) {
  // Transición suave de colores al cambiar de tema (no en la primera pintura).
  if (el.dataset.theme) {
    el.classList.add('theme-anim');
    clearTimeout(animTimer);
    animTimer = setTimeout(() => el.classList.remove('theme-anim'), 360);
  }
  el.dataset.theme = t.mode;
  el.dataset.skin = t.skin;
  for (const [k, v] of Object.entries(t.vars)) el.style.setProperty(k, v);
  el.dataset.pastel = t.pastel ? 'true' : 'false';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t.vars['--bg']!);
}
