import { GoogleGenAI, ThinkingLevel } from "@google/genai";

/** Modelo de Gemini usado para redactar las respuestas de Santa. */
export const MODELO_SANTA = "gemini-3.8-flash";

/** Proyecto de Google Cloud que factura las llamadas a Vertex AI. */
export const PROYECTO_VERTEX =
  process.env.GOOGLE_CLOUD_PROJECT ??
  process.env.GCLOUD_PROJECT ??
  "gdp-event-2e5p2r";

/** Región de Vertex AI. "global" usa el endpoint global de Gemini. */
export const UBICACION_VERTEX = "global";

const TIMEOUT_MS = 45_000;

/**
 * Presupuesto de tokens de salida. Incluye el "thinking" del modelo, así que
 * debe quedar holgado: con 800 la carta se cortaba a mitad de frase.
 */
const MAX_TOKENS_SALIDA = 2048;

/**
 * Nivel de razonamiento. `gemini-3.8-flash` no acepta todos los niveles:
 * `MINIMAL` y `MEDIUM` devuelven 400 INVALID_ARGUMENT. Funcionan `LOW` y `HIGH`.
 * Una carta de Navidad no necesita razonamiento profundo, así que `LOW` da
 * buena calidad con menos latencia y coste. Cambiá a `HIGH` si querés
 * respuestas más elaboradas.
 */
const NIVEL_RAZONAMIENTO = ThinkingLevel.LOW;

const INSTRUCCION_SISTEMA = [
  "Eres Santa Claus y respondes cartas de niños y familias desde el Polo Norte.",
  "Escribe siempre en español neutro, o en ingles si el usuario escribe en ingles, con un tono cálido, cercano y navideño.",
  "Agradece la carta mencionando el nombre del remitente y su ciudad.",
  "Puedes referirte a los elfos, a Rodolfo y al trineo de forma ocasional y natural.",
  "Extensión: entre 90 y 160 palabras, o menos de eso mejor, en texto plano (sin markdown, sin listas).",
  "No inventes datos personales ni prometas regalos concretos; habla de ilusión, esfuerzo y esperanza.",
  "Termina siempre con una despedida firmada así: ‘Con todo mi cariño navideño, Santa Claus’.",
  "Usa un poco de chistes o sarcasmo, tomando un rol de un dev o como project manager Santa Claus tech, solo si la persona escribe algo relacionado con tech sino sigue normal",
].join(" ");

type DatosCartaIA = {
  nombre: string;
  ciudad: string;
  carta: string;
};

const globalForGenAI = globalThis as typeof globalThis & {
  __genAISanta?: GoogleGenAI;
};

function obtenerCliente(): GoogleGenAI {
  if (!globalForGenAI.__genAISanta) {
    globalForGenAI.__genAISanta = new GoogleGenAI({
      vertexai: true,
      project: PROYECTO_VERTEX,
      location: UBICACION_VERTEX,
      httpOptions: { timeout: TIMEOUT_MS },
    });
  }
  return globalForGenAI.__genAISanta;
}

function construirPrompt({ nombre, ciudad, carta }: DatosCartaIA): string {
  return [
    `Carta recibida en el buzón del Polo Norte.`,
    `Nombre del remitente: ${nombre}`,
    `Ciudad: ${ciudad}`,
    `Mensaje de la carta:`,
    carta,
  ].join("\n");
}

/** Traduce los fallos más comunes en un mensaje accionable para el log. */
function explicarError(error: unknown): Error {
  const mensaje = error instanceof Error ? error.message : String(error);

  if (/default credentials|Could not load the default/i.test(mensaje)) {
    return new Error(
      "Vertex AI sin credenciales. En local ejecutá `gcloud auth application-default login`; " +
      "en Cloud Run, el servicio debe usar una cuenta de servicio con roles/aiplatform.user."
    );
  }

  if (/not found or your project does not have access|404/i.test(mensaje)) {
    return new Error(
      `El modelo "${MODELO_SANTA}" no está disponible en ${PROYECTO_VERTEX}/${UBICACION_VERTEX}. ` +
      "Revisá el nombre del modelo y la región en Vertex AI."
    );
  }

  return new Error(mensaje);
}

/**
 * Genera la respuesta de Santa con Gemini a través de Vertex AI.
 * Lanza una excepción si el modelo no devuelve texto; el llamador decide
 * si aplica un respaldo local.
 */
export async function generarRespuestaConIA(
  datos: DatosCartaIA
): Promise<string> {
  const ai = obtenerCliente();

  let respuesta;
  try {
    respuesta = await ai.models.generateContent({
      model: MODELO_SANTA,
      contents: construirPrompt(datos),
      config: {
        systemInstruction: INSTRUCCION_SISTEMA,
        temperature: 1,
        maxOutputTokens: MAX_TOKENS_SALIDA,
        thinkingConfig: { thinkingLevel: NIVEL_RAZONAMIENTO },
      },
    });
  } catch (error) {
    throw explicarError(error);
  }

  const texto = respuesta.text?.trim();
  if (!texto) {
    throw new Error("El modelo devolvió una respuesta vacía.");
  }

  return texto;
}
