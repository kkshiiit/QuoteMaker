import { useSkin } from '../hooks';
/** Íconos de trazo propios (24×24, stroke 2). Decorativos por defecto (aria-hidden). */
const P: Record<string, string> = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  box: 'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  calculator: 'M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM8 6h8v4H8zM8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  truck: 'M1 4h13v12H1zM14 9h4l4 4v3h-8M5.5 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17.5 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  receipt: 'M5 2v20l3-2 2 2 2-2 2 2 2-2 3 2V2l-3 2-2-2-2 2-2-2-2 2zM9 8h6M9 12h6M9 16h4',
  wallet: 'M20 7H5a2 2 0 0 1 0-4h13v4M3 5v14a2 2 0 0 0 2 2h15V7M16 14h.01',
  chart: 'M3 3v18h18M7 15l4-4 3 3 6-6',
  palette: 'M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-2a2 2 0 0 0-1.4 3.4A2 2 0 0 1 12 22zM7.5 10.5h.01M11 7h.01M16 8.5h.01',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  cloud: 'M17.5 19H7a5 5 0 1 1 1.1-9.9A6 6 0 0 1 19.6 11 4 4 0 0 1 17.5 19z',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
  share: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
  message: 'M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 20.5l1.6-5.3A8.4 8.4 0 1 1 21 11.5z',
  copy: 'M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  plus: 'M12 5v14M5 12h14',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  archive: 'M21 8v13H3V8M1 3h22v5H1zM10 12h4',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  back: 'M15 18l-6-6 6-6',
  check: 'M20 6 9 17l-5-5',
  alert: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 1 1 8 0v4',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff: 'M17.9 17.9A10.8 10.8 0 0 1 12 20C5 20 1 12 1 12a19 19 0 0 1 5.1-5.9M9.9 4.2A9.6 9.6 0 0 1 12 4c7 0 11 8 11 8a19 19 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2M1 1l22 22',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
  tag: 'M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8zM7 7h.01',
  refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15',
  x: 'M18 6 6 18M6 6l12 12',
  duplicate: 'M8 8h12v12H8zM4 16V4h12',
  external: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3',
  database: 'M12 8c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3zM4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  layers: 'M12 2 2 7l10 5 10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
  cart: 'M3 3h2l2.4 12.1a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 7H6M9 21h.01M18 21h.01',
  store: 'M3 9l1.5-5h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6',
  globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20',
  image: 'M3 5h18v14H3zM8.5 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M21 15l-5-5L5 19',
  video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3',
  instagram: 'M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M17.5 6.5h.01',
  facebook: 'M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z',
  tiktok: 'M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3a5 5 0 0 0 5 5',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 17l.8 2.2L22 20l-2.2.8L19 23l-.8-2.2L16 20l2.2-.8z',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z',
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z',
  minus: 'M5 12h14',
  menu: 'M3 6h18M3 12h18M3 18h18',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 15V9a4 4 0 0 1 4-4h6M18 9v6a4 4 0 0 1-4 4H8',
  stack: 'M4 7h16M4 12h16M4 17h10',
  bell: 'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  bed: 'M3 18V7M3 13h18v5M21 13a3 3 0 0 0-3-3h-7v3M7 11.5a1.5 1.5 0 1 0 0-.01',
  shirt: 'M8 3 4 6l2 4 2-1v12h8V9l2 1 2-4-4-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3z',
  baby: 'M9 3h6l1 4-2 2v4l3 8H7l3-8V9L8 7zM10 3a2 2 0 0 0 4 0',
  candle: 'M8 10h8v11H8zM12 10V7M12 2.5c1.5 1.5 1.5 3 0 4.5-1.5-1.5-1.5-3 0-4.5z',
  incense: 'M5 21h14M12 21V9M9 21l1-6M15 21l-1-6M12 6c-1-1-1-2 0-3M15 7c-1-1-1-2 0-3M9 7c-1-1-1-2 0-3',
  flame: 'M12 22a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-3-2 2-3 4-3 7a6 6 0 0 0 6 6z',
  chair: 'M7 3h10v9H7zM5 12h14v3H5zM7 15v6M17 15v6',
  lamp: 'M8 3h8l3 8H5zM12 11v8M8 21h8',
  bath: 'M4 12h16v3a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM6 12V5a2 2 0 0 1 4 0M7 20l-1 2M17 20l1 2',
  hanger: 'M12 6.5a2 2 0 1 1 2-2c0 1.2-2 1.6-2 3.2v.8M12 8.5 2.8 15.6A1.3 1.3 0 0 0 3.6 18h16.8a1.3 1.3 0 0 0 .8-2.4z',
  onesie: 'M9 3h6l5 3-2 4-2-1v7l-2 4h-4l-2-4V9l-2 1-2-4zM10 3a2 2 0 0 0 4 0M10 20h4',
  burner: 'M6 21h12M7 21l1-7h8l1 7M8 14V9h8v5M12 9V6M12 2.5c1.3 1.3 1.3 2.7 0 4-1.3-1.3-1.3-2.7 0-4zM10 17h4',
  scan: 'M3 7V4a1 1 0 0 1 1-1h3M17 3h3a1 1 0 0 1 1 1v3M21 17v3a1 1 0 0 1-1 1h-3M7 21H4a1 1 0 0 1-1-1v-3M7 8v8M10 8v8M13 8v8M16 8v8',
  coins: 'M12 7c3.9 0 7-1.1 7-2.5S15.9 2 12 2 5 3.1 5 4.5 8.1 7 12 7zM5 4.5v4C5 9.9 8.1 11 12 11s7-1.1 7-2.5v-4M5 8.5v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-4M5 12.5v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-4',
  clipboard: 'M9 3h6v3H9zM7 4.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V5.5a1 1 0 0 0-1-1h-1M8.5 11h7M8.5 14.5h7M8.5 18h4',
  calendar: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
  pie: 'M21.2 15.9A10 10 0 1 1 8 2.8M22 12A10 10 0 0 0 12 2v10z',
  barsUp: 'M5 20v-6M12 20V9M19 20V4',
  zap: 'M13 2 3 14h9l-1 8 10-12h-9z',
  car: 'M5 17h14M3 13l2-6h14l2 6v5h-3v-2H6v2H3zM7 13h.01M17 13h.01',
  paint: 'M4 4h13v5H4zM17 6.5h3V12h-8v3M11 15h2v6h-2z',
  shelf: 'M3 7h18M3 7v3M21 7v3M7 10l-2 6M17 10l2 6M3 18h18',
  wood: 'M4 8l12-4 4 4-12 4zM4 8v4l4 4 12-4V8M8 12v4',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  checkCircle: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM8 12.5l2.5 2.5L16 9.5',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  sock: 'M9 2h6v9l3 4a3.5 3.5 0 0 1-5 5l-4-4V2zM9 6h6',
};

export type IconName = keyof typeof P;

export function Icon({ name, label, className }: { name: IconName; label?: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
      focusable="false"
    >
      <path d={P[name]} />
    </svg>
  );
}

export const APP_NAME = 'QuoteMaker';
/** Nombre que muestra el logo del diseño Chediek Home. */
export const BRAND_CH = 'Chediek Home';

/**
 * Logotipo tipográfico: monograma serif con el nombre en versalitas cruzando las letras.
 * Con el tema de Chediek Home dice «CH · CHEDIEK HOME» (como el diseño de referencia); con
 * el tema de la familia Shitakoi lleva el sello rojo y «QM · QUOTEMAKER». Hereda el color del texto.
 */
export function Wordmark({ size = 34, className = '' }: { size?: number; className?: string }) {
  const skin = useSkin();
  if (skin === 'shitakoi') {
    return (
      <span className={`wordmark wm-shitakoi ${className}`} style={{ fontSize: size }} role="img" aria-label={APP_NAME}>
        <LogoMark size={Math.round(size * 0.78)} />
        <span className="wm-mono" aria-hidden="true">
          <span className="wm-ch">QM</span>
          <span className="wm-name">QUOTEMAKER</span>
        </span>
      </span>
    );
  }
  return (
    <span className={`wordmark ${className}`} style={{ fontSize: size }} role="img" aria-label={BRAND_CH}>
      <span className="wm-ch" aria-hidden="true">
        CH
      </span>
      <span className="wm-name" aria-hidden="true">
        CHEDIEK HOME
      </span>
    </span>
  );
}

/**
 * Sello de la familia Shitakoi: un sello hanko rojo, apenas girado, con una etiqueta de
 * precio dibujada en línea. Es el mismo dibujo del ícono de la app (docs/brand/shitakoi).
 */
export function LogoMark({ size = 32, title }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="12 12 84 84" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <g transform="rotate(-4 54 54)">
        <rect x="15" y="15" width="78" height="78" rx="11.7" fill="#d7263d" />
        <rect x="21.63" y="21.63" width="64.74" height="64.74" rx="6.435" fill="none" stroke="#f7f1e5" strokeWidth="2.028" />
        <g transform="translate(29.82 29.82) scale(1.0075)" fill="none" stroke="#f7f1e5" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M25.5 7.5 H40.5 V22.5 L23 40 L8 25 Z" />
          <circle cx="33.6" cy="14.4" r="2.5" />
          <path d="M17.2 25.4 L22.6 30.8 M20.6 22 L26 27.4" strokeWidth="2.8" />
        </g>
      </g>
    </svg>
  );
}
