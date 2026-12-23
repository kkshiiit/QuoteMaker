import { Link } from 'react-router-dom';
import { Catalog } from '../components/Catalog';
import { Icon } from '../components/Icon';
import { EmptyState, PageHeader } from '../components/ui';

export default function Products() {
  return (
    <>
      <PageHeader
        title="Productos"
        actions={
          <Link className="btn btn-primary fab" to="/productos/nuevo">
            <Icon name="plus" />
            <span className="fab-text">Nuevo producto</span>
          </Link>
        }
      />
      <Catalog
        empty={
          <EmptyState
            icon="box"
            title="Todavía no hay productos"
            text="Cargá lo que vendés con foto, precio, colores y stock. Después, registrando compras y gastos, la app calcula el costo real y te sugiere un precio."
            action={
              <Link className="btn btn-primary" to="/productos/nuevo">
                <Icon name="plus" />
                Nuevo producto
              </Link>
            }
          />
        }
      />
    </>
  );
}
