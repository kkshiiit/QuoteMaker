/** Pastillas: la misma forma para categorías, estados, filtros y orden en toda la app. */
import { Icon, type IconName } from './Icon';

export interface ChipOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
  count?: number;
}

/** Grupo de opciones como pastillas (una sola elegida), para hojas de filtros. */
export function ChipChoice<T extends string>({ legend, value, options, onChange }: { legend: string; value: T; options: Array<ChipOption<T>>; onChange: (v: T) => void }) {
  return (
    <fieldset className="chip-choice">
      <legend>{legend}</legend>
      <div className="chips-wrap">
        {options.map((o) => (
          <button key={o.value} type="button" className="chip" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
            {value === o.value ? <Icon name="check" /> : o.icon && <Icon name={o.icon} />}
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Fila deslizable de pastillas (estados, categorías), como las pestañas de Mercado Libre. */
export function ChipRow<T extends string>({ label, value, options, onChange, className = '' }: { label: string; value: T; options: Array<ChipOption<T>>; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={`cat-chips ${className}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className="chip" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.icon && <Icon name={o.icon} />}
          {o.label}
          {o.count !== undefined && <span className="chip-count num">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
