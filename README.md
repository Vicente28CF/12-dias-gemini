# 🎅 La Correspondencia de Santa

Una aplicación web navideña: escribes tu carta, la envías al Polo Norte y **Gemini redacta la respuesta de Santa en tiempo real**, que llega en forma de postal. Las cartas quedan guardadas en un buzón compartido donde cualquiera puede leer las respuestas.

Proyecto realizado para el **reto de Código Facilito en colaboración con Google**, explorando tres pilares: **Google Cloud** (infraestructura), **Gemini** (IA generativa) y **Firestore** (persistencia).

**Demo en producción:** <https://correspondencia-santa-974781625944.us-central1.run.app>

![Vista de escritorio](docs/preview-desktop.png)

---

## Índice

- [Qué hace](#qué-hace)
- [Stack](#stack)
- [Google Cloud en este proyecto](#google-cloud-en-este-proyecto)
- [Cómo funciona](#cómo-funciona)
- [API](#api)
- [System Prompt](#system-prompt)
- [Correr en local](#correr-en-local)
- [Despliegue en Cloud Run](#despliegue-en-cloud-run)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Diseño](#diseño)
- [Seguridad](#seguridad)
- [Pendientes](#pendientes)
- [Créditos](#créditos)

---

## Qué hace

- **Formulario de carta:** nombre, ciudad y mensaje, con límite de 500 caracteres, contador en tiempo real, chips de sugerencias y validación en cliente y servidor.
- **Postal de respuesta:** al enviar, los elfos "entregan" tu carta y aparece una postal con el texto que redacta Santa, más una copia de lo que escribiste.
- **Buzón compartido:** pestaña con las cartas más recientes de otros niños, con fecha relativa (*"hace 3 minutos"*) y la opción de volver a ver cada postal.
- **Respuesta de emergencia:** si Gemini no responde, una plantilla navideña local sostiene la experiencia sin romper nada.

---

## Stack

| Capa | Tecnología |
| --- | --- |
| Framework | **Next.js 16** (App Router, salida `standalone`) |
| Lenguaje | **TypeScript** |
| Estilos | **Tailwind CSS v4** (`@tailwindcss/turbopack`) |
| IA | **Gemini** vía SDK `@google/genai` sobre **Vertex AI** |
| Base de datos | **Cloud Firestore** (SDK `@google-cloud/firestore`) |
| Runtime | Node.js 22+ |
| Infra | **Google Cloud Run** (contenedor multi-etapa, puerto `8080`) |

---

## Google Cloud en este proyecto

| Servicio | Para qué se usa | Dónde vive |
| --- | --- | --- |
| **Vertex AI → Gemini** (`gemini-3.8-flash`) | Redacta la respuesta de Santa a partir de nombre, ciudad y carta | `src/lib/santa-ai.ts` |
| **Cloud Firestore** | Persiste las cartas y sus respuestas (colección `cartas`) | `src/lib/firestore.ts` |
| **Cloud Run** | Ejecuta la app en contenedores, con escalado a cero | `Dockerfile` + `gcloud run deploy` |

**Autenticación:** Application Default Credentials (ADC). Sin API keys ni archivos JSON de credenciales en el repositorio.

- En **local**: `gcloud auth application-default login`
- En **Cloud Run**: la cuenta de servicio del servicio, con rol `roles/aiplatform.user`

**Decisiones de IA que costaron aprender:**

- `maxOutputTokens: 2048` — el conteo incluye los tokens de *thinking*; con 800 la carta se cortaba a mitad de frase.
- `ThinkingLevel.LOW` — `MINIMAL` y `MEDIUM` devuelven `400 INVALID_ARGUMENT` en este modelo; `LOW` da buena calidad con menos latencia.
- El campo `fuente` (`"gemini"` | `"plantilla"`) indica qué camino respondió, para poder medirlo.
- Si Gemini falla, se usa una plantilla local: **la respuesta nunca se rompe**.

---

## Cómo funciona

```
Navegador                    Next.js (Cloud Run)                Google Cloud
─────────                    ───────────────────                ────────────
POST /api/carta  ──────────► validación + rate limit
                             │
                             ├─ generarRespuestaConDetalle() ──► Gemini (Vertex AI)
                             │        ◄──────────────────────────  texto de Santa
                             │
                             ├─ guardarCartaEnFirestore() ─────► Firestore (colección "cartas")
                             │
◄────────────────────────────┴─ { carta, respuesta, fuente } 201

GET /api/cartas  ──────────► últimos 20 resúmenes ◄─────────── Firestore
◄──────────────────────────  { cartas } 200   (sin el texto original)
```

---

## API

### `POST /api/carta`

Envía una carta y recibe la respuesta de Santa.

```bash
curl -X POST https://correspondencia-santa-974781625944.us-central1.run.app/api/carta \
  -H "Content-Type: application/json" \
  -d '{"nombre":"Sofía","ciudad":"Monterrey","carta":"Querido Santa, este año aprendí a andar en bici."}'
```

**Respuesta `201`:**

```json
{
  "carta": {
    "id": "abc123",
    "nombre": "Sofía",
    "ciudad": "Monterrey",
    "respuesta": "Querida Sofía: ...",
    "createdAt": "2026-12-18T15:04:05.000Z"
  },
  "respuesta": "Querida Sofía: ...",
  "fuente": "gemini"
}
```

| Código | Cuándo |
| --- | --- |
| `201` | Carta procesada y guardada |
| `400` | Validación fallida (`error` + `fieldErrors`) |
| `415` | `Content-Type` distinto de `application/json` |
| `413` | Cuerpo mayor a 8 KB |
| `429` | Rate limit por IP |

`carta` puede ser `null` si Firestore falla: la respuesta de Santa se entrega igual.

### `GET /api/cartas`

Devuelve los últimos 20 resúmenes ordenados por fecha descendente. **No incluye el texto original de la carta**, solo nombre, ciudad, respuesta y fecha.

```json
{ "cartas": [ { "id": "...", "nombre": "...", "ciudad": "...", "respuesta": "...", "createdAt": "..." } ] }
```

---

## System Prompt

Texto exacto del prompt de sistema que recibe Gemini en cada llamada. Vive en la constante `INSTRUCCION_SISTEMA` de [`src/lib/santa-ai.ts`](src/lib/santa-ai.ts) y se envía como `systemInstruction`.

```text
Eres Santa Claus y respondes cartas de niños y familias desde el Polo Norte. Escribe siempre en español neutro, o en ingles si el usuario escribe en ingles, con un tono cálido, cercano y navideño. Agradece la carta mencionando el nombre del remitente y su ciudad. Puedes referirte a los elfos, a Rodolfo y al trineo de forma ocasional y natural. Extensión: entre 90 y 160 palabras, o menos de eso mejor, en texto plano (sin markdown, sin listas). No inventes datos personales ni prometas regalos concretos; habla de ilusión, esfuerzo y esperanza. Termina siempre con una despedida firmada así: ‘Con todo mi cariño navideño, Santa Claus’. Usa un poco de chistes o sarcasmo, tomando un rol de un dev o como project manager Santa Claus tech, solo si la persona escribe algo relacionado con tech sino sigue normal
```

Al prompt de usuario se le añaden el nombre, la ciudad y el mensaje de la carta (función `construirPrompt`), así que el modelo ve las tres piezas por separado.

## Correr en local

**Requisitos:** Node.js 22+, npm, y la CLI de `gcloud` para las credenciales.

```bash
# 1. Dependencias
npm install

# 2. Credenciales de Google Cloud (una sola vez)
gcloud auth application-default login

# 3. Servidor de desarrollo
npm run dev
```

Abre <http://localhost:3000>.

Para probar el build de producción:

```bash
npm run build
npm start
```

**Variables de entorno opcionales** (si no se definen, se usa el proyecto por defecto):

| Variable | Default |
| --- | --- |
| `GOOGLE_CLOUD_PROJECT` / `GCLOUD_PROJECT` | `gdp-event-2e5p2r` |

> Sin credenciales, la app sigue funcionando: `fuente` volverá `"plantilla"`.

---

## Despliegue en Cloud Run

```bash
gcloud run deploy correspondencia-santa \
  --source . \
  --region us-central1 \
  --project gdp-event-2e5p2r \
  --allow-unauthenticated
```

Cloud Run construye la imagen con el `Dockerfile` (build multi-etapa, salida `standalone`, escucha en `0.0.0.0:8080`) y crea una nueva revisión; el tráfico pasa a ella automáticamente.

---

## Estructura del proyecto

```text
correspondencia-santa/
├── docs/
│   ├── preview-desktop.png       # Capturas para este README
│   └── preview-mobile.png
├── public/
│   ├── fonts/                    # Lora + Plus Jakarta Sans (woff2, auto-hospedados)
│   └── images/                   # Banner, sello, ilustraciones
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── carta/route.ts    # POST: validación → Gemini → Firestore
│   │   │   └── cartas/route.ts   # GET: 20 cartas recientes (resumen)
│   │   ├── globals.css           # @font-face, papel, matasellos, print CSS
│   │   ├── layout.tsx            # Metadatos y tipografías
│   │   └── page.tsx              # Interfaz principal (cliente)
│   ├── components/
│   │   └── Snowfall3D.tsx        # Copos de nieve (respeta reduced-motion)
│   └── lib/
│       ├── santa-ai.ts           # Cliente de Gemini en Vertex AI
│       ├── santa.ts              # Orquestación + plantillas de respaldo
│       ├── firestore.ts          # Persistencia en Firestore
│       └── security.ts           # Validación, rate limit, honeypot
├── Dockerfile                    # Build multi-etapa para Cloud Run
├── SPEC.md                       # Especificación técnica
└── package.json
```

---

## Diseño

La interfaz está construida como **correo postal**, no como un formulario genérico:

- **Tipografía propia:** [Lora](https://www.google.com/fonts/specimen/Lora) para el texto de las cartas y los titulares, [Plus Jakarta Sans](https://www.google.com/fonts/specimen/Plus+Jakarta+Sans) para la interfaz. Ambas se sirven desde `public/fonts` con `font-display: swap`.
- **Materiales:** campos en papel crema opaco con tinta oscura, textarea con rayas de cuaderno, la respuesta sobre papel con estampilla y matasellos rotado.
- **Un solo acento por trabajo:** rojo para la acción, neutros para el estado, dorado para el énfasis.
- **Ruido reducido:** sin orbes, sin *glow*, sin desenfoques pesados; la nieve está limitada a 38 copos en móvil y 80 en escritorio.
- **Accesibilidad:** contraste verificado (≥ 4.5:1 en texto funcional), foco visible con anillo dorado, `role="status"` para anuncios, y `prefers-reduced-motion` respetado.
- **Impresión:** `@media print` deja solo la postal, sin la interfaz.

---

## Seguridad

- Validación de campos en cliente y servidor (longitudes, texto recortado, errores por campo).
- **Rate limit por IP** y **honeypot** contra bots, con mensajes en voz de Santa en lugar de jerga técnica.
- Límite de 8 KB para el cuerpo de la petición.
- Sin claves de API en el código ni en el repositorio: solo ADC.
- `GET /api/cartas` no expone el texto original de las cartas.

---

## Pendientes

- **Moderación de contenido** de entrada y salida de Gemini, más registro de tokens consumidos por carta.
- **Límites de uso** más finos si la app se abre al público general.
- Revisar los avisos de lint heredados (`react-hooks/set-state-in-effect` en `page.tsx`).

---

## Créditos

- **Reto:** Código Facilito ✕ Google — Google Cloud, Gemini y Firestore.
- **Infraestructura:** Google Cloud (Vertex AI, Firestore, Cloud Run).
- **Modelo:** `gemini-3.8-flash` en Vertex AI.
- **Tipografías:** Lora (Catharsis Fonts) y Plus Jakarta Sans (Tokotype), distribuidas bajo SIL Open Font License.
