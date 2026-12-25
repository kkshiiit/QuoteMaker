<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/banner-oscuro.png">
  <img src="docs/media/banner.png" alt="QuoteMaker: costos reales, precios con margen y presupuestos. Una app de Shitakoi" width="100%">
</picture>

<br>

[![Última versión](https://img.shields.io/github/v/release/kkshiiit/QuoteMaker?label=versi%C3%B3n&style=flat-square&color=d7263d)](https://github.com/kkshiiit/QuoteMaker/releases/latest)
[![Pruebas](https://img.shields.io/github/actions/workflow/status/kkshiiit/QuoteMaker/ci.yml?branch=releases&label=pruebas&style=flat-square)](https://github.com/kkshiiit/QuoteMaker/actions/workflows/ci.yml)
[![Web y Android](https://img.shields.io/badge/web%20%C2%B7%20Android-PWA%20%C2%B7%20APK-3ddc84?style=flat-square&logo=android&logoColor=white)](#instalar)
[![Sin conexión](https://img.shields.io/badge/funciona-sin%20conexi%C3%B3n-5c564d?style=flat-square)](#privacidad)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-5c564d?style=flat-square)](LICENSE)

<b>Español</b> · <a href="README.en.md">English</a>

**Calculá el costo real de cada producto, ponele un precio con margen sano y armá presupuestos sin mostrar nunca tus costos.**<br>
Compras, gastos, ventas y presupuestos en PDF o WhatsApp, en la compu o en el teléfono, aunque no haya internet.

<a href="https://github.com/kkshiiit/QuoteMaker/releases/latest"><img src="https://img.shields.io/badge/Descargar_APK-Android-d7263d?style=for-the-badge&logo=android&logoColor=white" alt="Descargar el APK de QuoteMaker" height="44"></a>
&nbsp;
<a href="https://kkshiiit.github.io/QuoteMaker/"><img src="https://img.shields.io/badge/Abrir_en_el_navegador-Web-1b1b1b?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Abrir QuoteMaker en el navegador" height="44"></a>
&nbsp;
<a href="https://cafecito.app/kkshiiit"><img src="https://img.shields.io/badge/Invitar_un_cafecito-%E2%98%95-ffc93c?style=for-the-badge" alt="Invitar un cafecito" height="44"></a>

</div>

---

### Uso

<p align="center"><img src="docs/media/gifs/recorrido-android.gif" alt="Recorrido por la app en Android: inicio, productos, costos, presupuestos, documento y estadísticas" width="300"></p>

1. Cargás tus **compras y gastos** (viajes, combustible, envíos, embalaje).
2. La app calcula el **costo real** de cada producto y te sugiere un **precio con el margen que buscás**.
3. Armás un **presupuesto** con tus productos y lo mandás en **PDF o WhatsApp**.
4. El cliente ve solo precios y condiciones: **tus costos nunca salen de la app**.

**QuoteMaker** es una herramienta **privada** para tu negocio. Los clientes no tienen cuentas ni acceso: son contactos tuyos. Nada se manda ni cambia de estado sin que vos lo hagas.

## Contenido

- [Qué hace](#qué-hace)
- [Instalar](#instalar)
- [Privacidad](#privacidad)
- [Qué no hace](#qué-no-hace)
- [Para desarrollar](#para-desarrollar)
- [Apoyar](#apoyar)
- [Autor](#autor)
- [Licencia](#licencia)

## Qué hace

- **Productos y proveedores**: catálogo con SKU, categorías, unidad, imagen optimizada, proveedor habitual, estado activo/archivado, historial de costos.
- **Compras**: proveedor, fecha, referencia, moneda, artículos, descuentos y cargos de factura (prorrateados por valor), comprobante adjunto.
- **Gastos asignables**: a una compra, a productos o sin asignar; distribución por unidades, valor, peso, volumen, porcentaje o importe manual, con **desglose previo** y residuos de redondeo exactos. **Nunca se cuentan dos veces.**
- **Costo real por lote** con trazabilidad e historial; anular compras o gastos recalcula sin borrar historia.
- **Gastos generales** (alquiler, internet…), únicos o recurrentes, prorrateables por unidad.
- **Calculadora**: margen vs markup (no son sinónimos), punto de equilibrio, cargos % y fijos, impuestos, descuentos, redondeos comerciales, escenarios y comparación con el precio actual.
- **Clientes privados** con notas que jamás salen en documentos.
- **Presupuestos**: ítems del catálogo o libres, descuentos por ítem y generales, impuesto, envío cobrado, validez, condiciones, historial de eventos, duplicado y **estados manuales** (Borrador, Enviado, Aceptado, Rechazado, Vencido, Cancelado). Al marcarlo como Enviado **se congela** una copia: cambios futuros de costos o precios no lo alteran.
- **PDF y WhatsApp sin filtraciones**: se generan desde un modelo público con *allowlist* explícita; pruebas automáticas extraen el texto y los metadatos del PDF y fallan ante cualquier dato interno.
- **Estadísticas**, **personalización** (claro/oscuro/automático, paletas, color propio con contraste AA garantizado), **respaldos versionados** y **sincronización opcional** con Supabase Free.

| Inicio | Presupuesto | Documento para el cliente |
|---|---|---|
| ![Inicio en escritorio](docs/media/screenshots/01-inicio-escritorio.png) | ![Editor de presupuesto con rentabilidad interna](docs/media/screenshots/10-presupuesto-escritorio.png) | ![Vista previa del documento comercial](docs/media/screenshots/11-vista-previa-documento-escritorio.png) |

| Móvil | Distribución de gastos | Calculadora |
|---|---|---|
| ![Inicio en móvil](docs/media/screenshots/01-inicio-movil.png) | ![Desglose de un gasto por peso](docs/media/screenshots/06-distribucion-gastos-movil.png) | ![Calculadora de precios en móvil](docs/media/screenshots/07-calculadora-precios-movil.png) |

| Ventas | Compartir producto | (+) Pasteles |
|---|---|---|
| ![Historial de ventas en el local y online](docs/media/screenshots/15-ventas-escritorio.png) | ![Compartir producto con fotos, precio y redes](docs/media/screenshots/16-compartir-producto-escritorio.png) | ![Elegir paleta pastel con vista previa](docs/media/screenshots/17-personalizacion-pasteles-escritorio.png) |

![Crear un presupuesto (GIF real de la app)](docs/media/gifs/05-crear-presupuesto.gif)

**Android** (capturas reales del emulador API 34 en CI):

| Productos | Presupuesto | Documento | Tema oscuro |
|---|---|---|---|
| ![Productos en Android](docs/media/android/android-03-productos.png) | ![Presupuesto en Android](docs/media/android/android-11-presupuesto.png) | ![Documento en Android](docs/media/android/android-12-documento.png) | ![Personalización oscura en Android](docs/media/android/android-14-personalizacion-oscuro.png) |

## Instalar

- **Web:** abrí [kkshiiit.github.io/QuoteMaker](https://kkshiiit.github.io/QuoteMaker/). Se puede instalar como app desde el navegador y funciona sin conexión. En la pantalla de inicio, «Probar con datos de ejemplo» carga datos 100 % inventados.
- **Android:**
  1. Descargá el APK de la [última versión](https://github.com/kkshiiit/QuoteMaker/releases/latest).
  2. Abrilo y aceptá instalar desde esa fuente.
  3. **Google Play Protect puede avisar** que la app es desconocida, porque todavía no está en Play Store. Tocá "Más detalles" y "Instalar de todas formas".

Más detalle en [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Privacidad

- Todo queda en tu dispositivo (IndexedDB). La sincronización con Supabase es **opcional** y solo se activa si la configurás.
- Los PDF y mensajes de WhatsApp salen de un modelo público con lista cerrada de campos: las pruebas automáticas leen el texto y los metadatos del PDF y fallan si aparece cualquier dato interno.
- Sin publicidad ni estadísticas de uso.

Más en [docs/SECURITY.md](docs/SECURITY.md) y la [política de privacidad](docs/PRIVACIDAD.md).

## Qué no hace

- No manda presupuestos ni cambia estados por su cuenta: los estados son manuales.
- No da cuentas ni acceso a tus clientes.
- No promete sincronizar: sin configurarla, muestra «Solo en este dispositivo».

### Estado y limitaciones conocidas

Lo verificado y lo pendiente está detallado en [docs/ROADMAP.md](docs/ROADMAP.md#estado-real). Lo principal:

- La sincronización cloud está implementada y probada contra **PostgreSQL real** (migración + RLS + motor de sync), pero **no contra un proyecto Supabase real**: no hay credenciales en este entorno. Sin configurarla, la app muestra «Solo en este dispositivo» y nunca finge sincronizar.
- Android usa **Capacitor** (WebView nativo), no Kotlin/Compose. Ver la justificación en [ARCHITECTURE.md](docs/ARCHITECTURE.md#por-qué-capacitor-y-no-kotlincompose).
- Pruebas e2e en CI con Chromium, Firefox, WebKit (motor de Safari) e iPhone emulado. Safari real en un dispositivo Apple no se probó.

## Para desarrollar

### Desarrollo rápido

Requiere Node.js 22 y Rust (target `wasm32-unknown-unknown` + `wasm-bindgen-cli 0.2.130`; ver [INSTALLATION](docs/INSTALLATION.md)).

```bash
npm ci
npm run dev          # servidor de desarrollo
npm test             # pruebas unitarias
npm run test:integration  # PostgreSQL real: migración + RLS + sync
npm run test:e2e     # Playwright + axe (requiere npm run build)
npm run test:rust    # núcleo en Rust: fmt, clippy, pruebas y paridad con la versión TS
npm run android:apk  # requiere Android SDK + JDK 21
```

### Documentación

| Para usar | Para desarrollar |
|---|---|
| [Guía de usuario](docs/USER_GUIDE.md) | [Arquitectura](docs/ARCHITECTURE.md) |
| [Instalación](docs/INSTALLATION.md) | [Base de datos y sync](docs/DATABASE.md) |
| [Preguntas frecuentes](docs/FAQ.md) | [Seguridad y privacidad](docs/SECURITY.md) |
| [Costo cero](docs/ZERO-COST.md) | [Rendimiento](docs/PERFORMANCE.md) · [Accesibilidad](docs/ACCESSIBILITY.md) |
| [Changelog](CHANGELOG.md) | [PRD](docs/PRD.md) · [Roadmap](docs/ROADMAP.md) · [CLAUDE.md](CLAUDE.md) |

## Apoyar

QuoteMaker es **gratis y de código abierto**. Si te sirve, podés invitar un cafecito:

<a href="https://cafecito.app/kkshiiit"><img src="https://img.shields.io/badge/Invitar_un_cafecito-%E2%98%95-ffc93c?style=for-the-badge" alt="Invitar un cafecito" height="40"></a>

También ayuda dejar una ⭐ en el repo.

## Autor

Hecho por **[kkshiiit](https://github.com/kkshiiit)**.

[![TikTok](https://img.shields.io/badge/TikTok-@kkshiiitt-000000?style=for-the-badge&logo=tiktok&logoColor=white)](https://www.tiktok.com/@kkshiiitt)
[![Instagram](https://img.shields.io/badge/Instagram-@kkshiii.t-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://www.instagram.com/kkshiii.t)
[![YouTube](https://img.shields.io/badge/YouTube-@kkshiii.t-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://www.youtube.com/@kkshiii.t)

Hecha por **Shitakoi 下恋**, apps chiquitas hechas con cuidado.

[![Shitakoi en TikTok](https://img.shields.io/badge/TikTok-@shitakoiapps-d7263d?style=for-the-badge&logo=tiktok&logoColor=white)](https://www.tiktok.com/@shitakoiapps)
[![Shitakoi en Instagram](https://img.shields.io/badge/Instagram-@shitakoiapps-d7263d?style=for-the-badge&logo=instagram&logoColor=white)](https://www.instagram.com/shitakoiapps)
[![Shitakoi en X](https://img.shields.io/badge/X-@shitakoiapps-d7263d?style=for-the-badge&logo=x&logoColor=white)](https://x.com/shitakoiapps)

## Licencia

[MIT](LICENSE). Sin dependencias comerciales.

---

<p align="center">
  <b>Por Shitakoi 下恋</b><br>
  <sub>侘び寂び: lo simple e imperfecto también es lindo.</sub>
</p>
