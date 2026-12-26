/**
 * Cambio rápido de tema: modo claro / oscuro / automático y colores de firma. Cada toque se
 * aplica al instante a toda la app (la app misma es la vista previa) y se puede deshacer.
 */
import type { Preferences } from '../../domain/types';
import { usePrefs } from '../hooks';
import { findPalette, PALETTES, resolveTheme, skinOf, type Skin } from '../theme/theme';
import { Icon, LogoMark } from './Icon';

export const THEME_MODES: Array<{ value: Preferences['themeMode']; label: string; icon: 'sun' | 'moon' | 'sparkle' }> = [
  { value: 'light', label: 'Claro', icon: 'sun' },
  { value: 'dark', label: 'Oscuro', icon: 'moon' },
  { value: 'system', label: 'Automático', icon: 'sparkle' },
];

export function ModeSwitch({ compact = false }: { compact?: boolean }) {
  const [prefs, update] = usePrefs();
  return (
    <div className={`mode-switch ${compact ? 'compact' : ''}`} role="radiogroup" aria-label="Modo de color">
      {THEME_MODES.map((m) => (
        <button key={m.value} type="button" role="radio" aria-checked={prefs.themeMode === m.value} onClick={() => void update({ themeMode: m.value })}>
          <Icon name={m.icon} />
          <span>{m.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Muestras de color: círculo partido con el fondo y el botón principal de cada paleta. */
export function PaletteSwatches({ ids, size = 40 }: { ids?: string[]; size?: number }) {
  const [prefs, update] = usePrefs();
  const dark = typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches;
  const list = ids ? ids.map(findPalette) : PALETTES.filter((p) => p.group === 'firma');
  return (
    <div className="palette-swatches" role="radiogroup" aria-label="Colores">
      {list.map((p) => {
        const t = resolveTheme({ themeMode: prefs.themeMode, paletteId: p.id, customAccent: null }, dark);
        const on = !prefs.customAccent && prefs.paletteId === p.id;
        return (
          <button key={p.id} type="button" role="radio" aria-checked={on} aria-label={p.name} title={p.name} className="pal-swatch" style={{ width: size, height: size }} onClick={() => void update({ paletteId: p.id, customAccent: null })}>
            <span style={{ background: `linear-gradient(135deg, ${t.vars['--bg']} 0 50%, ${t.vars['--accent-fill']} 50% 100%)` }} />
          </button>
        );
      })}
    </div>
  );
}

const SKINS: Array<{ paletteId: string; skin: Skin; name: string; text: string }> = [
  { paletteId: 'chediek', skin: 'chediek', name: 'Chediek Home', text: 'Rosa empolvado, logo CH y botones cacao. Es el predeterminado.' },
  { paletteId: 'shitakoi', skin: 'shitakoi', name: 'Shitakoi', text: 'El estilo de la familia: papel, tinta y sello rojo, con el logo QM.' },
];

/**
 * Tema de la app: el diseño de Chediek Home (predeterminado) o el de la familia Shitakoi.
 * Se aplica al instante; el modo claro / oscuro se mantiene.
 */
export function SkinPicker() {
  const [prefs, update] = usePrefs();
  const current = skinOf(prefs);
  const dark = typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches;
  return (
    <div className="skin-picker" role="radiogroup" aria-label="Tema de la app">
      {SKINS.map((s) => {
        const t = resolveTheme({ themeMode: prefs.themeMode, paletteId: s.paletteId, customAccent: null }, dark);
        const on = current === s.skin && (s.skin === 'shitakoi' || !prefs.customAccent);
        return (
          <button
            key={s.skin}
            type="button"
            role="radio"
            aria-checked={on}
            className="skin-card"
            onClick={() => void update({ paletteId: s.paletteId, customAccent: null })}
          >
            <span className="skin-preview" aria-hidden="true" style={{ background: t.vars['--bg'], color: t.vars['--ink'] }}>
              {s.skin === 'shitakoi' ? <LogoMark size={30} /> : <span className="skin-ch">CH</span>}
              <span className="skin-btn" style={{ background: t.vars['--accent-fill'] }} />
            </span>
            <span className="skin-text">
              <strong>{s.name}</strong>
              <span className="small muted">{s.text}</span>
            </span>
            {on && <Icon name="checkCircle" className="skin-check" />}
          </button>
        );
      })}
    </div>
  );
}
