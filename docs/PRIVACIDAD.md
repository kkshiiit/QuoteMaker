# Política de privacidad de QuoteMaker

Última actualización: 25 de diciembre de 2026.

QuoteMaker (Chediek Home) es una herramienta para tu negocio: costos, precios, ventas, compras, stock y presupuestos. Es de la familia Shitakoi.

Contacto: [CORREO DE CONTACTO]

## En pocas palabras

Todo se guarda en tu dispositivo. No hay publicidad, estadísticas ni rastreadores, y la app no carga nada de servidores ajenos (ni fuentes, ni librerías). Nada sale sin que vos lo pidas.

## Qué datos guarda y dónde

En el almacenamiento de la app en tu dispositivo (IndexedDB; en Android, el almacenamiento privado de la app):

- Datos de tu negocio: productos, costos, proveedores, ventas, compras, gastos, stock y presupuestos.
- Datos de tus clientes que cargues: nombre, teléfono, correo, dirección, CUIT y notas privadas.
- Fotos y videos de productos, y comprobantes de compra.

Las **fotos** (de productos y de comprobantes) se re-codifican en el dispositivo y pierden los datos ocultos (EXIF): ubicación GPS, modelo del teléfono y fecha. Los **videos** se guardan y se comparten tal cual: si tu teléfono les pone la ubicación, la llevan.

## Qué sale del dispositivo

Solo cuando vos lo pedís:

- **PDF y mensajes para clientes:** salen de una lista cerrada de campos comerciales. Costos, márgenes, proveedores y notas privadas nunca se incluyen.
- **WhatsApp, Google Maps y redes:** al tocar, se abre esa app o página con el texto o las direcciones que armaste.
- **Copias de seguridad:** el archivo `.json` tiene toda la información interna; guardalo en un lugar privado.

## Nube (opcional)

Las versiones publicadas de QuoteMaker **no** traen nube. Si alguien arma su propia versión con Supabase:

- Se crea una cuenta con correo y contraseña. La contraseña la guarda Supabase, no QuoteMaker.
- Cada cuenta solo puede ver y cambiar sus propios datos (seguridad por fila en la base).
- La conexión es cifrada (HTTPS).

## Permisos

En Android solo pide **Internet**, que se usa únicamente para la nube opcional y para abrir los links que tocás. La copia automática de Google está apagada.

## Borrar tus datos

Podés borrar cada registro desde la app. Para borrar todo: desinstalá la app (Android) o borrá los datos del sitio en tu navegador (web). Las copias que exportaste quedan donde las guardaste.

## Menores

Es una herramienta de negocio y no está dirigida a menores de 13 años.

## Cambios

Si esta política cambia, se actualiza la fecha de arriba y se avisa en el CHANGELOG.
