import { FieldValue, Firestore } from "@google-cloud/firestore";
import type { CartaInput, CartaResumen } from "@/lib/santa";

/**
 * Persistencia de las cartas en Firestore (modo nativo).
 *
 * Solo se usa en el servidor. Las credenciales salen de la ADC:
 * `gcloud auth application-default login` en local y la cuenta de servicio
 * del proyecto en Cloud Run. Nunca hay API keys ni archivos JSON de
 * credenciales en el repositorio.
 */

/** Proyecto de Google Cloud que aloja la base de datos. */
const PROYECTO =
  process.env.GOOGLE_CLOUD_PROJECT ??
  process.env.GCLOUD_PROJECT ??
  "gdp-event-2e5p2r";

const COLECCION_CARTAS = "cartas";

/** Sin índice compuesto: un solo campo ordenado + limit no lo requiere. */
const LIMITE_RECIENTES = 20;

const globalForFirestore = globalThis as typeof globalThis & {
  __firestoreSanta?: Firestore;
};

function obtenerDb(): Firestore {
  if (!globalForFirestore.__firestoreSanta) {
    globalForFirestore.__firestoreSanta = new Firestore({ projectId: PROYECTO });
  }
  return globalForFirestore.__firestoreSanta;
}

/** Convierte un `Timestamp` de Firestore a ISO 8601; `null` si no es válido. */
function aIso(valor: unknown): string | null {
  const candidato = valor as { toDate?: () => Date } | null | undefined;
  if (typeof candidato?.toDate !== "function") return null;
  const fecha = candidato.toDate();
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString();
}

/**
 * Guarda una carta en la colección `cartas` con `createdAt` como timestamp
 * del servidor (`FieldValue.serverTimestamp()`).
 *
 * Devuelve el resumen con el id y la fecha reales que asignó Firestore.
 */
export async function guardarCartaEnFirestore(
  datos: CartaInput & { respuesta: string }
): Promise<CartaResumen> {
  const ref = await obtenerDb().collection(COLECCION_CARTAS).add({
    nombre: datos.nombre,
    ciudad: datos.ciudad,
    carta: datos.carta,
    respuesta: datos.respuesta,
    createdAt: FieldValue.serverTimestamp(),
  });

  // Relectura del documento para devolver el timestamp exacto del servidor.
  const guardado = await ref.get();
  const campos = guardado.data();

  return {
    id: ref.id,
    nombre: datos.nombre,
    ciudad: datos.ciudad,
    respuesta: datos.respuesta,
    createdAt: aIso(campos?.createdAt) ?? new Date().toISOString(),
  };
}

/**
 * Las cartas más recientes (hasta 20) ordenadas por `createdAt`
 * descendente, sin exponer el texto original de la carta.
 */
export async function obtenerCartasRecientesDeFirestore(): Promise<
  CartaResumen[]
> {
  const snapshot = await obtenerDb()
    .collection(COLECCION_CARTAS)
    .orderBy("createdAt", "desc")
    .limit(LIMITE_RECIENTES)
    .get();

  const cartas: CartaResumen[] = [];
  for (const doc of snapshot.docs) {
    const campos = doc.data();
    const createdAt = aIso(campos?.createdAt);
    // Un documento sin timestamp todavía no es visible en la lista.
    if (!createdAt) continue;

    cartas.push({
      id: doc.id,
      nombre: String(campos?.nombre ?? ""),
      ciudad: String(campos?.ciudad ?? ""),
      respuesta: String(campos?.respuesta ?? ""),
      createdAt,
    });
  }

  return cartas;
}
