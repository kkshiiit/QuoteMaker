# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versionado semántico.

## [Sin publicar]

### Agregado
- **Sincronización:** para crear una cuenta hay que aceptar que la copia se guarda en Estados Unidos, con la política de privacidad a mano. Quien ya tiene cuenta entra igual que antes.
- **Información:** enlace a la política de privacidad y a las licencias completas de las librerías y las letras que trae la app.

### Corregido
- **Política de privacidad:** decía que las versiones publicadas no traen nube, y sí la traen. Ahora explica qué se sube, dónde queda, quién lo ve, cómo pedir que se borre y a qué correo escribir.

### Seguridad
- `serde_json` 1.0.158, con la corrección de la serie 1.0.157.
- Las acciones de terceros de la CI quedan fijadas a un commit exacto.

## [1.4.0] — 2026-12-26

### Cambiado
- **Tema Chediek Home (predeterminado) igual al diseño de referencia:** fondo rosa empolvado con luz arriba, tarjetas de vidrio claro, logo «CH · CHEDIEK HOME», botones cacao en píldora y barra inferior de 6 pestañas (Inicio, Productos, Pedidos, Clientes, Gastos y Calc.).
- **Inicio:** buscador con botón para escanear códigos (cámara, donde el dispositivo lo permite), mosaicos de categorías con ícono y «Productos destacados» en 3 columnas (corazón, colores y precio). El catálogo completo, con stock y botones para armar pedidos, sigue en Productos.
- **Ficha de producto:** volver, favorito y compartir arriba; título debajo de la foto; precio y stock en una fila; botón ancho «Guardar cambios» siempre a mano.
- **Pedido:** renglones compactos con foto, − / + y tacho; subtotal, envío y total; método de entrega; «Descargar recibo», «WhatsApp» y «Generar pedido» abajo.
- **Panel de Gastos:** pestañas Diario / Quincenal / Mensual con ícono, tres tarjetas y detalle por rubro (con gastos generales) que se abre para ver cada gasto.
- **Calculadora de Precios:** pantalla propia (pestaña «Calc.»), producto arriba, costo, gastos asignados y margen deseado, precio recomendado grande con su desglose, colores y notas del producto, y «Guardar Producto» (crea el producto nuevo con costo, precio y notas).
- **Segunda vuelta de fidelidad con el diseño:** letras Cormorant Garamond e Inter incluidas en la app (sin descargas), logo CH en negrita, barra inferior flotante y redondeada, bienvenida con la foto del diseño, las 7 categorías en una fila y en el orden en que se crearon, renglones del pedido con lápiz para editar descripción, precio, descuento y color, y en la Calculadora «Período de gastos» (reparte los gastos generales entre las unidades estimadas) en la misma fila que costo y gastos asignados.
- **Datos de ejemplo de Chediek Home:** sábanas (colores y medidas Full / Queen / King, 42 en stock), fundas, toallitas, velas, sahumerios y difusor, con fotos tomadas del diseño de referencia.
- Los importes en pantalla se ven como en el diseño: «$24.990» (sin «,00» cuando no hay centavos). Los PDF y el mensaje de presupuesto no cambian.

### Agregado
- **Tema de la app en Ajustes y Personalización:** «Chediek Home» (predeterminado) o «Shitakoi», el estilo de la familia (papel, tinta y sello rojo, con el logo QM y el sello), en claro y oscuro.
- Prueba de accesibilidad (axe) del tema Shitakoi en claro y oscuro.

### Corregido
- Las pastillas de filtros (Presupuestos, Pedidos) se achicaban y cortaban el texto: ahora la fila se desliza.
- En la compu, la ficha de producto y el pedido no mostraban el favorito ni el menú «⋯» que en el celular van arriba.

## [1.3.0] — 2026-12-06

### Cambiado
- **Interfaz rehecha desde cero según el mockup:** barra inferior con 4 accesos grandes (Inicio, Productos, Pedidos, Clientes); Gastos y Calculadora en el menú; escala tipográfica más legible (base 16 px); bienvenida ilustrada con tres pantallas deslizables (quieta con «reducir movimiento»).
- **Núcleo de cálculo en Rust (WebAssembly):** todas las cuentas de dinero (prorrateo, costeo, precios, presupuestos, ventas, stock, envíos y períodos) y el armado de los documentos públicos (presupuesto, recibo y producto compartido) corren en `crates/qm-core`. Los resultados son idénticos a la versión anterior (comparados en decenas de miles de casos). Los documentos públicos se arman con tipos que no tienen campos internos y se verifican dos veces (Rust y TypeScript).
- La interfaz se dibuja sin esperar al núcleo; los importes del inicio muestran «…» hasta que carga.
- Se quitó `big.js` de la app; el núcleo pesa 355 KB (111 KB comprimido).

### Agregado
- **Datos protegidos:** almacenamiento persistente, aviso de respaldo cada 14 días cuando no hay nube y estado del último respaldo.
- Guía para actualizar el APK con firma fija sin perder datos.

### Corregido
- Textos que no entraban: listas con «…», buscadores con ayuda corta, filtros en fila pareja, plurales, montos y códigos sin partir.
- Casillas de los filtros a todo el ancho.

### Seguridad
- Dependencias sin vulnerabilidades conocidas (`npm audit`: 0; crates de Rust revisadas con RustSec): DOMPurify 3.5.1 (lo usa jsPDF), cross-spawn 7.1.2, terser 5.51.4, tar 8.1.3 y glob 15.0.0.

## [1.2.0] — 2026-11-18

### Agregado
- **Colores, talles y stock:** variantes por producto (muestras de color, selector libre con nombre sugerido, talles frecuentes), control de stock por variante con ingreso, ajuste por conteo, rotura/pérdida y devolución; aviso de stock bajo; pantalla **Stock**. El saldo es la suma de movimientos inmutables (sin conflictos de sincronización entre dispositivos).
- **Pedidos:** estados borrador / confirmado / entregado / cancelado (sólo manuales); el stock se descuenta al confirmar o vender y vuelve al cancelar (idempotente: editar no descuenta dos veces); aviso de faltantes. Presupuesto aceptado → pedido confirmado.
- **Seña y saldo:** pagos parciales con fecha, medio y concepto; filtro «con saldo a cobrar».
- **Entrega:** retiro o envío con dirección y fecha; costo interno del envío.
- **Estimador de envíos:** nafta, pasajes, tiempo, peajes, recargo y redondeo; link gratuito a la ruta en el mapa; aplica el precio al pedido.
- **Comprobante / recibo** en PDF y WhatsApp con la nueva allowlist `PublicReceipt` y pruebas anti-filtración (texto, streams y metadatos del PDF).
- **Panel de gastos** diario / quincenal / mensual con promedio diario y gráfico por categoría.
- **Rediseño según las propuestas:** barra inferior Inicio / Productos / Ventas / Clientes + **menú lateral**; catálogo en **grilla** con chips de categorías, **favoritos** y «Destacados» en el Inicio; KPIs de pedidos por entregar y stock bajo.
- Migración `20261118000003_stock.sql` (colección `stockMoves`).
- **Estilo de la referencia visual:** paleta de firma **Rosé Chediek** (predeterminada) en claro y oscuro (rosa empolvado y beige, botones cacao en claro y rosa en oscuro), títulos serif, monograma **CH · CHEDIEK HOME**, encabezado móvil con menú, logo, avisos de stock bajo y pedidos por entregar; barra inferior Inicio · Productos · Pedidos · Clientes · Gastos · Calc.; pantalla de bienvenida con «Comenzar»; Inicio con buscador, categorías con ícono y productos destacados; ficha de producto con foto grande, colores con nombre, talles en cápsulas, stock con − / + e «Ingresar stock» y precio sugerido; pedido con foto por renglón y − / +.

- **Eliminar con confirmación** clientes, productos, proveedores, categorías, gastos generales, ventas y pedidos (devuelve el stock), presupuestos en borrador y compras/gastos anulados. El foco inicial queda en «Cancelar»; los históricos se conservan.
- **Tema al instante:** tocar un modo o paleta cambia toda la app (con Deshacer); cambio rápido en el menú; paletas de firma Rosé, Arena y cacao, Salvia y Glicina en claro y oscuro.
- **Interfaz rehecha desde cero según el mockup:** fondo liso, tarjetas blancas con borde fino (sin vidrio ni desenfoque), títulos serif, barra inferior pegada al borde con la sección activa en rosa, grilla de 3 columnas, botón «+» único en listas, «Agregar gasto» al final de la lista, botones de guardar al final del contenido (nunca tapan campos), controles de 24 px o más y animaciones suaves que respetan «reducir movimiento».

- **Datos protegidos:** se pide almacenamiento persistente al navegador; aviso en el Inicio para hacer un respaldo (sin nube, cada 14 días, posponible); estado y fecha del último respaldo en Respaldo.
- **APK con firma fija** (secretos de GitHub): las versiones nuevas se instalan encima sin perder datos.

### Corregido
- Los diálogos dentro de un formulario ya no envían el formulario de fondo.

## [1.1.0] — 2026-11-18 · Chediek Home

### Agregado
- **Nueva identidad: Chediek Home.** Nombre, ícono (casa con puerta en arco, 3 conceptos en `docs/brand`), splash de Android y presentación de bienvenida en el primer inicio.
- **Diseño «Spatial»:** tarjetas de vidrio translúcido con desenfoque, brillos de fondo del color elegido, profundidad y controles en cápsula; barra lateral y barra inferior flotantes. Respeta «menos transparencia» y «menos movimiento».
- **Temas y colores:** claro, oscuro y automático; 9 paletas clásicas y el grupo **(+) Pasteles** (Menta, Lavanda, Durazno, Celeste, Rosa, Limón) que tiñen el fondo; color propio. Cada opción muestra una vista previa en miniatura y hay una vista previa grande antes de aplicar. Contraste AA verificado por prueba para las 15 paletas en claro y oscuro.
- **Historial de ventas:** ventas presenciales en el local y online (WhatsApp, Instagram, Facebook, TikTok, Mercado Libre, tienda web), con o sin cliente, forma de pago, descuentos, impuesto y envío. Totales por canal, por plataforma y por cliente; ganancia interna con costos congelados; anular/restaurar. Desde un presupuesto aceptado se registra la venta con un toque. La ficha de cada cliente muestra sus compras.
- **Compartir productos** con fotos (hasta 6, optimizadas en el dispositivo), videos (guardados sólo en el dispositivo), descripción, precio y links directos a Instagram, Facebook y TikTok. Todo incluido por defecto; cada parte se puede quitar. Vista previa clara antes de compartir y texto editable.
- **Redes sociales del negocio** en Configuración (@usuario o link). Los presupuestos (PDF y WhatsApp) pueden incluir los links.
- Migración `20261118000002_sales.sql` para sincronizar ventas en Supabase.

### Seguridad y privacidad
- Nueva allowlist `PublicProduct` + pruebas anti-filtración: al compartir un producto nunca salen costo, margen, proveedor, SKU interno ni notas.
- Los links a redes se validan por dominio (no se aceptan URLs de otros sitios).
- CSP: se permite `media-src blob:` sólo para reproducir videos locales.

### Corregido
- Al pasar de una ficha guardada a «nueva» (venta o producto) el formulario podía conservar datos de la ficha anterior.

## [1.0.0] — 2026-11-17

Primera versión.

### Agregado
- Dominio financiero decimal (big.js): margen, markup, precio objetivo con cargos, punto de equilibrio, redondeos comerciales, escenarios.
- Productos, categorías, proveedores; imágenes optimizadas en el dispositivo.
- Compras con descuento/cargos de factura prorrateados; comprobante adjunto; anulación.
- Gastos asignables a compras o productos con 6 criterios de distribución, desglose previo y residuos exactos; sin doble conteo.
- Costo real por lote, historial de costos, gastos generales recurrentes y prorrateo por unidad.
- Calculadora de precios.
- Clientes privados con detección de duplicados.
- Presupuestos: ítems de catálogo o libres, descuentos, impuesto, envío, validez, condiciones, estados manuales, copia congelada al enviar, duplicado, historial de eventos.
- PDF comercial y mensaje de WhatsApp desde `PublicQuoteDocument` (allowlist) con pruebas anti-filtración.
- Estadísticas, personalización (temas, paletas, color propio con contraste AA), respaldo/importación versionados, datos de ejemplo ficticios.
- Sincronización opcional con Supabase Free: migración con RLS, push idempotente, versionado optimista, conflictos explícitos.
- PWA instalable y offline; app Android con Capacitor (Sharesheet nativo, íconos y splash propios).
- Identidad visual original (3 conceptos, variantes, íconos).
- CI en GitHub Actions: tipos, lint, unitarias, integración con PostgreSQL, e2e con axe, APK, lint Android, emulador.

### Corregido durante el desarrollo
- `100.000` se interpretaba como 100 (ahora es cien mil, convención es-AR).
- Desborde horizontal en móvil en grillas con títulos largos.
- Barras de acción fijas que tapaban formularios en escritorio.
- Etiquetas duplicadas («Teléfono») en Configuración.
- El foco automático al cambiar de pantalla podía robar el foco del primer campo si se empezaba a escribir enseguida (se perdía texto). Ahora el título se enfoca al montarse la pantalla y nunca si ya hay un campo en uso.
- Búsquedas sensibles a acentos (ahora «martin» encuentra «Martín»).
- jsPDF actualizado a 4.2.1 por avisos de seguridad críticos en 3.x.
