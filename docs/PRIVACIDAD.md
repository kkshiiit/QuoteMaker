# Política de privacidad de QuoteMaker

Última actualización: 31 de diciembre de 2026.

QuoteMaker (Chediek Home) es una herramienta para tu negocio: costos, precios, ventas, compras, stock y presupuestos. Es de la familia Shitakoi.

**Responsable:** Shitakoi, proyecto personal de [kkshiiit](https://github.com/kkshiiit), Argentina.
**Contacto:** [shitakoi@proton.me](mailto:shitakoi@proton.me)

## En pocas palabras

Todo se guarda en tu dispositivo. La nube es privada: solo la usa quien administra la app, y desde la app no se pueden crear cuentas nuevas. Sin cuenta, la app anda completa.

No hay publicidad, estadísticas ni rastreadores, y la app no carga nada de servidores ajenos (ni fuentes, ni librerías). Nada sale sin que vos lo pidas.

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

La web y el APK publicados tienen una pantalla para iniciar sesión en **Menú → Sincronización**. Las cuentas las crea a mano quien administra la app; sin iniciar sesión, nada se sube. Con una cuenta:

- **Qué se guarda:** tu correo y una copia de lo que cargaste en la app: productos, costos, proveedores, ventas, compras, gastos, presupuestos, los datos de tus clientes, las fotos de productos y los comprobantes. Los videos quedan solo en tu dispositivo.
- **Para qué:** para tener los mismos datos en otro celular o compu. No se usan para nada más ni se venden.
- **Dónde:** en [Supabase](https://supabase.com/privacy), que guarda los datos por cuenta de QuoteMaker, en servidores de **Estados Unidos** (Oregón). Ese país no está en la lista argentina de países con protección adecuada, por eso solo se crea una cuenta con el acuerdo expreso de quien la va a usar.
- **Quién los ve:** cada cuenta solo puede ver y cambiar sus propios datos (seguridad por fila en la base). Quien administra el servidor puede técnicamente acceder a la base y lo hace solo para mantenerla o para cumplir un pedido tuyo.
- **Contraseña:** la guarda Supabase cifrada. QuoteMaker no la conoce.
- La conexión es cifrada (HTTPS).

Quien arma su propia versión con su propio Supabase es responsable de los datos que guarde ahí.

## Permisos

En Android solo pide **Internet**, que se usa únicamente para la nube, si iniciaste sesión, y para abrir los links que tocás. La copia automática de Google está apagada.

## Borrar tus datos

Podés borrar cada registro desde la app. Para borrar todo: desinstalá la app (Android) o borrá los datos del sitio en tu navegador (web). Las copias que exportaste quedan donde las guardaste.

**Si tenés una cuenta,** desinstalar la app no borra la copia de la nube. Escribí a [shitakoi@proton.me](mailto:shitakoi@proton.me) desde el correo de la cuenta y se borran la cuenta y todo lo que subió.

## Los datos de tus clientes

Los cargás vos y vos decidís para qué: frente a tus clientes, el responsable de esos datos sos vos. Cargá solo lo que necesites, y si un cliente te pide verlos, corregirlos o borrarlos, podés hacerlo desde su ficha.

## Tus derechos

Podés pedir gratis ver, corregir, actualizar o borrar tus datos escribiendo a [shitakoi@proton.me](mailto:shitakoi@proton.me). La Ley 25.326 da 10 días corridos para responder un pedido de acceso y 5 días hábiles para corregir o borrar.

LA AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.

## Menores

Es una herramienta de negocio y no está dirigida a menores de 13 años.

## Cambios

Si esta política cambia, se actualiza la fecha de arriba y se avisa en el CHANGELOG.
