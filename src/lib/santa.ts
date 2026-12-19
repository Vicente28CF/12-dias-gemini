import { generarRespuestaConIA, MODELO_SANTA } from "@/lib/santa-ai";

export const MAX_CARTA_LENGTH = 500;

export interface CartaInput {
  nombre: string;
  ciudad: string;
  carta: string;
}

/**
 * Resumen público de una carta, tal como lo sirve `GET /api/cartas` y
 * `POST /api/carta`. No incluye el texto original de la carta.
 */
export interface CartaResumen {
  id: string;
  nombre: string;
  ciudad: string;
  respuesta: string;
  /** ISO 8601 obtenida del timestamp del servidor de Firestore. */
  createdAt: string;
}

type PlantillaSanta = (datos: CartaInput) => string;

const PLANTILLAS_SANTA: PlantillaSanta[] = [
  ({ nombre, ciudad }) =>
    `Querido/a ${nombre},\n\n` +
    `¡Jo, jo, jo! Muchas gracias por tu hermosa carta enviada desde ${ciudad}. ` +
    `Apenas llegó al buzón del Polo Norte, mis elfos la leyeron con una sonrisa enorme mientras envolvían regalos junto a la chimenea.\n\n` +
    `Rodolfo ya está entrenando para iluminar el camino del trineo sobre los cielos de ${ciudad} esta Nochebuena. ` +
    `Sigue manteniendo ese espíritu tan cálido y generoso.\n\n` +
    `Con todo mi cariño navideño,\nSanta Claus`,

  ({ nombre, ciudad }) =>
    `¡Hola, ${nombre} hasta ${ciudad}!\n\n` +
    `Te agradezco de corazón por tomarte el tiempo de escribirme esta carta tan especial. ` +
    `El taller está lleno de música, chocolate caliente y elfos trabajando con mucha ilusión, y tu mensaje nos alegró el día entero.\n\n` +
    `Ya anoté tu nombre en el gran libro dorado y le pedí a Rodolfo que marque ${ciudad} en nuestra ruta principal del trineo.\n\n` +
    `¡Feliz Navidad y un abrazo gigante!\nSanta Claus`,

  ({ nombre, ciudad }) =>
    `Estimado/a ${nombre},\n\n` +
    `¡Qué alegría recibir noticias tuyas desde ${ciudad}! Gracias por compartir tus deseos conmigo en esta carta tan sincera.\n\n` +
    `Mientras revisaba el mapa estelar junto al trineo, los elfos me recordaron lo brillante que luce ${ciudad} en diciembre. ` +
    `Rodolfo y todo el equipo de renos están listos para emprender el vuelo mágico.\n\n` +
    `Que la paz y la alegría iluminen tu hogar,\nSanta Claus`,

  ({ nombre, ciudad }) =>
    `Querido/a ${nombre} de ${ciudad},\n\n` +
    `Muchas gracias por tu carta; llegó cubierta de un poquito de nieve mágica directamente a mi escritorio. ` +
    `Los elfos del taller de carpintería y empaque celebraron leer tus palabras.\n\n` +
    `Ya estamos puliendo los cascabeles del trineo y preparando zanahorias frescas para Rodolfo antes de salir rumbo a ${ciudad}. ` +
    `Nunca dejes de creer en la magia de estas fechas.\n\n` +
    `Con mucho afecto,\nSanta Claus`,

  ({ nombre, ciudad }) =>
    `¡Feliz Navidad, ${nombre}!\n\n` +
    `Recibí tu carta desde ${ciudad} y quiero agradecerte muchísimo por escribirme. ` +
    `Cada mensaje como el tuyo llena de energía el taller de los elfos y hace brillar aún más la nariz de Rodolfo.\n\n` +
    `Guarda un espacio junto al árbol porque el trineo pasará muy pronto por ${ciudad} llevando buenos deseos y mucha esperanza.\n\n` +
    `Hasta muy pronto,\nSanta Claus`,
];

function seleccionarIndicePlantilla({ nombre, ciudad, carta }: CartaInput): number {
  const semilla = `${nombre}|${ciudad}|${carta}`;
  let hash = 0;
  for (let i = 0; i < semilla.length; i += 1) {
    hash = (hash * 31 + semilla.charCodeAt(i)) >>> 0;
  }
  return hash % PLANTILLAS_SANTA.length;
}

/** Indica de dónde salió el texto: Gemini o el respaldo local. */
export type FuenteRespuesta = "gemini" | "plantilla";

export interface RespuestaSanta {
  respuesta: string;
  fuente: FuenteRespuesta;
}

/**
 * Genera la respuesta navideña cálida en español para la carta recibida.
 *
 * Usa Gemini en Vertex AI (ver `src/lib/santa-ai.ts`). Si la llamada al modelo
 * falla —por ejemplo, sin credenciales locales o sin red—, cae en las
 * plantillas prediseñadas para no romper la experiencia del usuario, e informa
 * en `fuente` cuál de los dos caminos se usó.
 */
export async function generarRespuestaConDetalle(
  datos: CartaInput
): Promise<RespuestaSanta> {
  try {
    const respuesta = await generarRespuestaConIA(datos);
    return { respuesta, fuente: "gemini" };
  } catch (error) {
    console.error(
      `[santa] Falló ${MODELO_SANTA} en Vertex AI; se usa una plantilla local.`,
      error
    );
    const indice = seleccionarIndicePlantilla(datos);
    return { respuesta: PLANTILLAS_SANTA[indice](datos), fuente: "plantilla" };
  }
}

/** Variante que solo devuelve el texto, para consumidores simples. */
export async function generarRespuesta(datos: CartaInput): Promise<string> {
  const { respuesta } = await generarRespuestaConDetalle(datos);
  return respuesta;
}
