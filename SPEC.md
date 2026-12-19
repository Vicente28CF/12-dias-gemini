# SPEC.md — La Correspondencia de Santa

## 1. Objetivo

**La Correspondencia de Santa** es una aplicación web navideña que permite a los usuarios escribir una carta dirigida a Santa Claus (indicando su nombre, su ciudad y su mensaje), enviarla al Polo Norte y recibir de inmediato una postal de respuesta cálida y festiva, además de consultar las cartas enviadas recientemente en un buzón compartido.

---

## 2. Stack técnico

- **Framework:** Next.js 16 (App Router, salida `standalone` para contenedores)
- **Lenguaje:** TypeScript
- **Estilos:** Tailwind CSS v4 (`@tailwindcss/turbopack`)
- **Runtime:** Node.js 22+
- **Despliegue objetivo:** Google Cloud Run (contenedor Docker multi-etapa en puerto `8080` y host `0.0.0.0`)

---

## 3. Funcionalidades

### Formulario de envío
- Panel izquierdo con tres campos obligatorios: **Tu nombre**, **Tu ciudad** y **Tu carta para Santa**.
- Límite de **500 caracteres** para la carta con contador en tiempo real.
- **Chips de sugerencias rápidas** que rellenan el texto de la carta con mensajes navideños prediseñados.
- Validación en cliente y en servidor (campos no vacíos tras recortar espacios y longitud máxima de 500 caracteres).
- Botón **"Enviar carta al Polo Norte"** con estado de envío y manejo claro de errores.

### Postal de Santa
- Al enviar el formulario, el buzón muestra el estado de carga **"Los elfos están entregando tu carta..."**.
- Al recibir la respuesta del servidor (`POST /api/carta`), se despliega una **postal navideña** con diseño de correo aéreo, matasellos del Polo Norte, destinatario, ciudad, el texto de respuesta de Santa y una copia de la carta enviada.

### Cartas recientes
- Pestaña **"Cartas recientes"** en el panel derecho que consulta `GET /api/carta` al cargar la página y se actualiza automáticamente al enviar una nueva carta.
- Lista el nombre del remitente, su ciudad, la fecha/hora de envío, el contenido de la carta y un botón **"Ver postal"** para abrir nuevamente la respuesta correspondiente en la pestaña principal.

---

## 4. Estructura de archivos

```text
correspondencia-santa/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   └── carta/
│   │   │       └── route.ts    # Endpoints GET y POST de cartas
│   │   ├── globals.css         # Estilos globales, Tailwind CSS y borde tipo correo aéreo
│   │   ├── layout.tsx          # Layout raíz, metadatos y tipografía (Lora + Plus Jakarta Sans)
│   │   └── page.tsx            # Interfaz principal en dos paneles
│   └── lib/
│       └── santa.ts            # Plantillas de generarRespuesta() y almacén en memoria
├── .dockerignore               # Exclusiones para la imagen Docker
├── .gcloudignore               # Exclusiones para gcloud builds / Cloud Run
├── .gitignore                  # Exclusiones de Git (incluye .env*)
├── Dockerfile                  # Build multi-etapa para producción (0.0.0.0:8080)
├── next.config.ts              # Configuración de Next.js con output: "standalone"
├── package.json                # Dependencias y scripts
├── SPEC.md                     # Especificación técnica del proyecto
└── tsconfig.json               # Configuración de TypeScript
```

---

## 5. Cómo correr en local

1. Instalar dependencias:
   ```bash
   npm install
   ```
2. Iniciar el servidor de desarrollo:
   ```bash
   npm run dev
   ```
3. Abrir en el navegador:
   `http://localhost:3000`

Para probar el build de producción localmente:
```bash
npm run build
npm run start
```

---

## 6. Cómo desplegar en Cloud Run

La aplicación incluye `output: "standalone"` en `next.config.ts`, un `Dockerfile` multi-etapa configurado para escuchar en `0.0.0.0:8080`, y archivos `.dockerignore` y `.gcloudignore`.

### Despliegue directo desde el código fuente con Google Cloud CLI

```bash
gcloud run deploy correspondencia-santa \
  --source . \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --port 8080
```

### Alternativa con build manual en Artifact Registry / Cloud Build

```bash
gcloud builds submit --tag gcr.io/TU_PROJECT_ID/correspondencia-santa
gcloud run deploy correspondencia-santa \
  --image gcr.io/TU_PROJECT_ID/correspondencia-santa \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --port 8080
```

---

## 7. Decisiones tomadas

- **Respuestas generadas por IA:** La función `generarRespuestaConDetalle({ nombre, ciudad, carta })` en `src/lib/santa.ts` llama a `generarRespuestaConIA()` (`src/lib/santa-ai.ts`), que usa el SDK `@google/genai` con `vertexai: true`, el proyecto `gdp-event-2e5p2r`, la ubicación `global` y el modelo `gemini-3.8-flash` (constante `MODELO_SANTA`). La autenticación usa Application Default Credentials: en local requiere `gcloud auth application-default login` y en Cloud Run la cuenta de servicio del servicio. `POST /api/carta` devuelve además el campo `fuente` (`"gemini"` o `"plantilla"`) para saber qué camino se usó; si la llamada al modelo falla, se usa una plantilla navideña local como respaldo para no romper la experiencia.
- **Presupuesto de tokens y razonamiento:** `maxOutputTokens` es 2048 porque el conteo incluye los tokens de *thinking*; con 800 la carta se cortaba a mitad de frase. El razonamiento se fija en `ThinkingLevel.LOW` (constante `NIVEL_RAZONAMIENTO`), suficiente para una carta cálida y con menor latencia/coste.
- **Almacenamiento en memoria del servidor:** Las cartas y sus respuestas se guardan en una lista en memoria (`globalThis.__cartasSanta`, con un tope de 50 registros recientes). Esto evita depender de una base de datos externa en esta primera versión, aunque implica que los datos se reinician si el servidor o contenedor de Cloud Run se detiene o escala a cero.
- **Salida `standalone` y puerto `8080`:** Se configuró Next.js para empaquetar solo las dependencias necesarias en `.next/standalone`, reduciendo el tamaño de la imagen Docker final y cumpliendo con el contrato de puerto `8080` de Cloud Run.

---

## 8. Pendientes

- ~~**Conectar un modelo de IA para las respuestas de Santa:**~~ Hecho: `generarRespuesta()` usa Gemini en Vertex AI (`gemini-3.8-flash`) manteniendo la misma firma y validaciones.
- **Redesplegar la revisión con IA:** La revisión activa en Cloud Run aún responde con plantillas (no incluye `santa-ai.ts` ni el campo `fuente`). Falta `gcloud run deploy --source .` para publicar la versión con Gemini.
- **Endurecer el uso de IA:** Añadir moderación de contenido de entrada/salida y registro de tokens consumidos por carta.
- **Persistencia permanente de cartas:** Migrar el almacén en memoria hacia una base de datos gestionada (como Cloud Firestore, Cloud SQL o PostgreSQL) para conservar las cartas entre reinicios y múltiples instancias de Cloud Run.
- **Moderación y control de tasa:** Agregar validación de contenido y rate limiting si la aplicación se abre al público general.
