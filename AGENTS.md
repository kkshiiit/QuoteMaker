# AGENTS.md

Las reglas para agentes de este repo están en [CLAUDE.md](CLAUDE.md), incluidas las leyes de UX de Shitakoi.

<!-- leyes-documentos:inicio -->
## Leyes de documentos de Shitakoi (obligatorio)

Todo lo que la app exporta o comparte (PDF, Excel, imágenes, texto para WhatsApp o para copiar) sigue [`docs/LEYES-DOCUMENTOS.md`](docs/LEYES-DOCUMENTOS.md): jerarquía, grilla, números a la derecha, letra legible, tablas que se escanean, gráficos simples (Tufte), marca de la familia, formato argentino, PDF A4 con metadatos y páginas, Excel con fórmulas y encabezado congelado, imagen de 1080 px y texto con un renglón vacío entre ítems y sin emojis.

- Antes de tocar una salida, leé `docs/LEYES-DOCUMENTOS.md`.
- Después de cada cambio, generá muestras reales y miralas **como imagen** (el PDF y el Excel pasados a PNG, el texto en una burbuja de chat). Repetí hasta que una vuelta entera no encuentre nada.
- La revisión automática: `npx vitest run tests/unit/docs.test.ts (con DOCS_OUT=<carpeta> guarda las muestras para mirarlas)`. Tiene que quedar en verde.
<!-- leyes-documentos:fin -->
