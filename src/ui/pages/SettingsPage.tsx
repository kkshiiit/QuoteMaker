import { useEffect, useState } from 'react';
import { getSettings, saveSettings } from '../../data/services';
import { D } from '../../domain/money';
import { ROUNDING_LABELS, type RoundingRule } from '../../domain/pricing';
import type { BusinessSettings } from '../../domain/types';
import { Icon } from '../components/Icon';
import { SkinPicker } from '../components/QuickTheme';
import { Link } from 'react-router-dom';
import { normalizeSocial, SOCIAL_LABELS, SOCIAL_ORDER } from '../../privacy/social';
import { Check, DecimalField, ErrorSummary, InternalLabel, PageHeader, SelectField, TextField, useToast } from '../components/ui';

const CURRENCIES = ['ARS', 'USD', 'EUR', 'UYU', 'CLP', 'MXN', 'COP', 'PEN', 'BRL', 'PYG', 'BOB'];

export default function SettingsPage() {
  const toast = useToast();
  const [form, setForm] = useState<BusinessSettings | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [initialNext, setInitialNext] = useState(1);
  useEffect(() => {
    void getSettings().then((s) => {
      setForm(s);
      setInitialNext(s.nextQuoteNumber);
    });
  }, []);
  if (!form) return <p role="status">Cargando…</p>;
  const set = <K extends keyof BusinessSettings>(k: K, v: BusinessSettings[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  const onSave = async () => {
    const e: string[] = [];
    if (!form.businessName.trim()) e.push('El nombre comercial es obligatorio (aparece en tus presupuestos).');
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.push('El email no es válido.');
    if (D(form.defaultTargetMarginPct || '0').plus(D(form.defaultPctCharges || '0')).gte(100)) e.push('Margen objetivo + cargos % deben sumar menos de 100 %.');
    if (!Number.isInteger(form.defaultValidityDays) || form.defaultValidityDays < 0 || form.defaultValidityDays > 365) e.push('La validez debe estar entre 0 y 365 días.');
    if (!Number.isInteger(form.nextQuoteNumber) || form.nextQuoteNumber < 1) e.push('El próximo número debe ser un entero positivo.');
    if (!/^[A-Za-z0-9_-]{0,8}$/.test(form.quotePrefix)) e.push('El prefijo admite hasta 8 letras, números, guion o guion bajo.');
    if (!/^[A-Za-z0-9_-]{0,8}$/.test(form.salePrefix ?? '')) e.push('El prefijo de ventas admite hasta 8 letras, números, guion o guion bajo.');
    for (const n of SOCIAL_ORDER) if (normalizeSocial(n, form[n]) === null) e.push(`${SOCIAL_LABELS[n]}: escribí el @usuario o el link a tu perfil de ${SOCIAL_LABELS[n]}.`);
    setErrors(e);
    if (e.length) return;
    // Conserva el próximo número más alto por si se creó un presupuesto mientras se editaba.
    const fresh = await getSettings();
    const next = form.nextQuoteNumber === initialNext ? fresh.nextQuoteNumber : form.nextQuoteNumber;
    await saveSettings({ ...form, nextQuoteNumber: next });
    setForm({ ...form, nextQuoteNumber: next });
    setInitialNext(next);
    toast('Ajustes guardados');
  };

  return (
    <>
      <PageHeader title="Ajustes" subtitle="Datos de tu negocio y valores por defecto." />
      <section className="card" aria-labelledby="aj-tema" style={{ marginBottom: 16 }}>
        <h2 id="aj-tema">Tema de la app</h2>
        <p className="small muted" style={{ marginTop: -4, marginBottom: 12 }}>
          Se aplica al instante. El modo claro u oscuro y más colores están en <Link to="/personalizacion">Personalización</Link>.
        </p>
        <SkinPicker />
      </section>
      <ErrorSummary errors={errors} />
      <form
        className="stack"
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          void onSave();
        }}
      >
        <section className="card">
          <h2>Identidad comercial</h2>
          <p className="small muted" style={{ marginTop: -6, marginBottom: 12 }}>
            Aparece en el encabezado de PDF y mensajes.
          </p>
          <div className="form-grid cols-2">
            <TextField label="Nombre comercial" required value={form.businessName} onChange={(v) => set('businessName', v)} />
            <TextField label="Razón social" value={form.legalName} onChange={(v) => set('legalName', v)} />
            <TextField label="Teléfono" type="tel" value={form.phone} onChange={(v) => set('phone', v)} />
            <TextField label="Email" type="email" value={form.email} onChange={(v) => set('email', v)} />
            <TextField label="Dirección" value={form.address} onChange={(v) => set('address', v)} />
            <TextField label="Sitio web o red social" value={form.website} onChange={(v) => set('website', v)} />
            <TextField label="CUIT / ID fiscal" value={form.taxId} onChange={(v) => set('taxId', v)} />
          </div>
          <fieldset style={{ marginTop: 12 }}>
            <legend>Mostrar en documentos</legend>
            <div className="form-grid cols-2">
              <Check label="Mostrar teléfono" checked={form.showBusinessContactPhone} onChange={(v) => set('showBusinessContactPhone', v)} />
              <Check label="Mostrar email" checked={form.showBusinessContactEmail} onChange={(v) => set('showBusinessContactEmail', v)} />
              <Check label="Mostrar dirección" checked={form.showBusinessAddress} onChange={(v) => set('showBusinessAddress', v)} />
              <Check label="Mostrar CUIT / ID fiscal" checked={form.showBusinessTaxId} onChange={(v) => set('showBusinessTaxId', v)} />
            </div>
          </fieldset>
        </section>

        <section className="card" aria-labelledby="set-social">
          <h2 id="set-social">Redes sociales</h2>
          <p className="small muted" style={{ marginTop: -6, marginBottom: 12 }}>
            Al compartir un producto o un presupuesto podés sumar links directos a tus perfiles. Escribí el @usuario o pegá el link.
          </p>
          <div className="form-grid cols-3">
            {SOCIAL_ORDER.map((n) => {
              const url = normalizeSocial(n, form[n]);
              return (
                <TextField
                  key={n}
                  label={n === 'facebook' ? 'Facebook (recomendado)' : SOCIAL_LABELS[n]}
                  value={form[n] ?? ''}
                  onChange={(v) => set(n, v)}
                  placeholder={n === 'facebook' ? 'facebook.com/tu.negocio' : '@tu.negocio'}
                  hint={url ? `Link: ${url}` : url === null ? 'No parece un perfil válido.' : 'Opcional.'}
                />
              );
            })}
          </div>
        </section>

        <section className="card">
          <h2>Presupuestos</h2>
          <div className="form-grid cols-3">
            <SelectField<string> label="Moneda" value={form.currency} onChange={(v) => set('currency', v)} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
            <TextField label="Nombre del impuesto" value={form.taxLabel} onChange={(v) => set('taxLabel', v)} hint="IVA, IGV…" />
            <DecimalField label="Impuesto por defecto" suffix="%" value={form.defaultTaxPct} onChange={(v) => set('defaultTaxPct', v || '0')} hint="0 si no discriminás impuestos." />
            <TextField label="Prefijo de numeración" value={form.quotePrefix} onChange={(v) => set('quotePrefix', v)} />
            <TextField label="Próximo número" inputMode="numeric" value={String(form.nextQuoteNumber)} onChange={(v) => set('nextQuoteNumber', Number.parseInt(v.replace(/\D/g, '') || '0', 10))} />
 <TextField label="Prefijo de ventas" value={form.salePrefix ?? 'V-'} onChange={(v) => set('salePrefix', v)} hint="Numeración de ventas (V-00001)." />
            <TextField label="Validez (días)" inputMode="numeric" value={String(form.defaultValidityDays)} onChange={(v) => set('defaultValidityDays', Number.parseInt(v.replace(/\D/g, '') || '0', 10))} />
            <TextField className="span-all" label="Condiciones por defecto" multiline value={form.defaultConditions} onChange={(v) => set('defaultConditions', v)} />
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2>Precios y costos</h2>
            <InternalLabel />
          </div>
          <div className="form-grid cols-3">
            <DecimalField label="Margen objetivo" suffix="%" value={form.defaultTargetMarginPct} onChange={(v) => set('defaultTargetMarginPct', v || '0')} hint="Sobre el precio de venta." />
            <DecimalField label="Cargos % sobre precio" suffix="%" value={form.defaultPctCharges} onChange={(v) => set('defaultPctCharges', v || '0')} hint="Comisiones de cobro." />
            <DecimalField label="Costos fijos por unidad" prefix="$" value={form.defaultFixedPerUnit} onChange={(v) => set('defaultFixedPerUnit', v || '0')} />
            <SelectField<RoundingRule> label="Redondeo de precios" value={form.rounding} onChange={(v) => set('rounding', v)} options={(Object.keys(ROUNDING_LABELS) as RoundingRule[]).map((r) => ({ value: r, label: ROUNDING_LABELS[r] }))} />
            <DecimalField label="Unidades vendidas por mes (estimado)" value={form.estimatedMonthlyUnits} onChange={(v) => set('estimatedMonthlyUnits', v || '0')} hint="Para prorratear gastos generales." />
            <TextField label="Costo desactualizado tras (días)" inputMode="numeric" value={String(form.costStaleDays)} onChange={(v) => set('costStaleDays', Number.parseInt(v.replace(/\D/g, '') || '0', 10))} />
          </div>
        </section>
        <div className="sticky-actions actions">
          <button className="btn btn-primary" type="submit">
            <Icon name="check" />
            Guardar ajustes
          </button>
        </div>
      </form>
    </>
  );
}
