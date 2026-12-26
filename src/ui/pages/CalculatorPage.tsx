import { useState } from 'react';
import { Icon } from '../components/Icon';
import { Dialog, PageHeader } from '../components/ui';
import Calculator from './Calculator';

/** Calculadora de precios (pestaña «Calc.» de la barra inferior), como el diseño de referencia. */
export default function CalculatorPage() {
  const [help, setHelp] = useState(false);
  return (
    <>
      <PageHeader
        title="Calculadora de Precios"
        subtitle="Recomendador de precio para tus productos."
        actions={
          <button type="button" className="btn btn-icon btn-ghost head-icon" aria-label="Cómo se calcula el precio" aria-haspopup="dialog" onClick={() => setHelp(true)}>
            <Icon name="info" />
          </button>
        }
      />
      <Calculator />
      <Dialog
        open={help}
        onClose={() => setHelp(false)}
        title="Cómo se calcula"
        className="sheet"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setHelp(false)}>
            Listo
          </button>
        }
      >
        <p>El precio recomendado cubre el costo del producto y los gastos asignados, y te deja el margen que elegís sobre el precio de venta.</p>
        <p className="small muted">Precio = (costo + gastos asignados) ÷ (1 − cargos % − margen %). Después se redondea según tus Ajustes.</p>
        <p className="small muted">Los gastos asignados son lo que le toca a cada unidad de tus fletes, embalajes y gastos generales.</p>
        <p className="small muted">Al elegir un período de gastos, los gastos generales se reparten entre las unidades que estimás vender (se configura en Ajustes) y ese importe queda en «Gastos asignados», donde lo podés cambiar.</p>
      </Dialog>
    </>
  );
}
