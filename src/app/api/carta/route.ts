import { NextResponse } from "next/server";
import { generarRespuestaConDetalle, type CartaResumen } from "@/lib/santa";
import { guardarCartaEnFirestore } from "@/lib/firestore";
import {
  obtenerIpCliente,
  validarCartaInput,
  verificarRateLimit,
} from "@/lib/security";

const MAX_BODY_BYTES = 8 * 1024;

/**
 * POST /api/carta
 * Recibe `{ nombre, ciudad, carta }` y devuelve `{ respuesta }` con la carta
 * que redacta Santa Claus (Gemini en Vertex AI) y `carta`, el resumen
 * guardado en Firestore (`null` si el guardado falla; la respuesta se
 * entrega igual).
 */
export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return NextResponse.json(
      { error: "Tipo de contenido no soportado. Usa application/json." },
      { status: 415 }
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "La solicitud excede el tamaño máximo permitido." },
      { status: 413 }
    );
  }

  const ip = obtenerIpCliente(request);
  const rateLimit = verificarRateLimit(ip);
  if (!rateLimit.permitido) {
    return NextResponse.json(
      {
        error: `¡Uf! Mis elfos necesitan un respiro. Vuelve en ${rateLimit.retryAfterSec} segundos y seguimos.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSec) },
      }
    );
  }

  let bodyText: string;
  try {
    bodyText = await request.text();
  } catch {
    return NextResponse.json(
      { error: "No se pudo leer el cuerpo de la solicitud." },
      { status: 400 }
    );
  }

  if (Buffer.byteLength(bodyText, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "La solicitud excede el tamaño máximo permitido." },
      { status: 413 }
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(bodyText);
  } catch {
    return NextResponse.json(
      { error: "El cuerpo de la solicitud debe ser un JSON válido." },
      { status: 400 }
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Datos inválidos para enviar la carta." },
      { status: 400 }
    );
  }

  const raw = body as Record<string, unknown>;

  // Campo honeypot anti-bots: debe llegar vacío
  if (typeof raw.sitioWeb === "string" && raw.sitioWeb.trim().length > 0) {
    return NextResponse.json(
      { error: "Algo se cruzó en el camino del trineo. Intenta enviar tu carta otra vez." },
      { status: 400 }
    );
  }

  const validacion = validarCartaInput(raw);
  if (!validacion.ok || !validacion.datos) {
    return NextResponse.json(
      {
        error: validacion.error,
        fieldErrors: validacion.fieldErrors,
      },
      { status: 400 }
    );
  }

  const { respuesta, fuente } = await generarRespuestaConDetalle(
    validacion.datos
  );

  // El guardado nunca puede romper la experiencia: si Firestore falla, la
  // respuesta de Santa se entrega igual y el error queda en los logs.
  let carta: CartaResumen | null = null;
  try {
    carta = await guardarCartaEnFirestore({ ...validacion.datos, respuesta });
  } catch (error) {
    console.error(
      "[api/carta] No se pudo guardar la carta en Firestore; se entrega la respuesta igual.",
      error
    );
  }

  return NextResponse.json(
    {
      carta,
      respuesta,
      fuente,
    },
    { status: 201 }
  );
}
