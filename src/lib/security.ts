import { MAX_CARTA_LENGTH, type CartaInput } from "@/lib/santa";

export const MIN_NOMBRE_LENGTH = 2;
export const MAX_NOMBRE_LENGTH = 80;
export const MIN_CIUDAD_LENGTH = 2;
export const MAX_CIUDAD_LENGTH = 80;
export const MIN_CARTA_LENGTH = 10;

const NOMBRE_REGEX = /^[\p{L}\p{M}\s.'-]+$/u;
const CIUDAD_REGEX = /^[\p{L}\p{M}0-9\s.,'-]+$/u;
const HTML_TAG_REGEX = /<[^>]*>/;
const URL_REGEX = /(https?:\/\/|www\.)/i;
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export interface CartaFieldErrors {
  nombre?: string;
  ciudad?: string;
  carta?: string;
}

export interface ValidacionResultado {
  ok: boolean;
  datos?: CartaInput;
  fieldErrors: CartaFieldErrors;
  error?: string;
}

export function limpiarTexto(valor: string): string {
  return valor
    .replace(CONTROL_CHARS_REGEX, "")
    .replace(/\r\n/g, "\n")
    .trim();
}

export function validarCampoNombre(valor: string): string | undefined {
  const limpio = limpiarTexto(valor);
  if (!limpio) {
    return "Santa necesita saber cómo te llamas.";
  }
  if (limpio.length < MIN_NOMBRE_LENGTH) {
    return "Tu nombre es muy cortito. Escríbelo completo.";
  }
  if (limpio.length > MAX_NOMBRE_LENGTH) {
    return "Tu nombre es muy largo. Prueba solo con tu nombre de pila.";
  }
  if (!NOMBRE_REGEX.test(limpio)) {
    return "Santa solo sabe leer letras en los nombres. Prueba sin números ni dibujos.";
  }
  return undefined;
}

export function validarCampoCiudad(valor: string): string | undefined {
  const limpio = limpiarTexto(valor);
  if (!limpio) {
    return "¿Desde qué ciudad nos escribes?";
  }
  if (limpio.length < MIN_CIUDAD_LENGTH) {
    return "Escribe el nombre de tu ciudad, aunque sea cortito.";
  }
  if (limpio.length > MAX_CIUDAD_LENGTH) {
    return "Ese nombre es muy largo para el sobre. Prueba solo con tu ciudad.";
  }
  if (URL_REGEX.test(limpio) || !CIUDAD_REGEX.test(limpio)) {
    return "Escribe solo el nombre de tu ciudad, sin enlaces ni símbolos.";
  }
  return undefined;
}

export function validarCampoCarta(valor: string): string | undefined {
  const limpio = limpiarTexto(valor);
  if (!limpio) {
    return "Tu carta está en blanco. Santa espera leerte.";
  }
  if (limpio.length < MIN_CARTA_LENGTH) {
    return `Cuéntale un poquito más: al menos ${MIN_CARTA_LENGTH} letras.`;
  }
  if (limpio.length > MAX_CARTA_LENGTH) {
    return `Tu carta es larguísima. Recórtala a ${MAX_CARTA_LENGTH} letras.`;
  }
  if (HTML_TAG_REGEX.test(limpio)) {
    return "Hay un símbolo que Santa no puede leer, como < o >. Quítalo y tu carta llegará volando.";
  }
  return undefined;
}

export function validarCartaInput(raw: Record<string, unknown>): ValidacionResultado {
  const nombreRaw = typeof raw.nombre === "string" ? raw.nombre : "";
  const ciudadRaw = typeof raw.ciudad === "string" ? raw.ciudad : "";
  const cartaRaw = typeof raw.carta === "string" ? raw.carta : "";

  const nombre = limpiarTexto(nombreRaw);
  const ciudad = limpiarTexto(ciudadRaw);
  const carta = limpiarTexto(cartaRaw);

  const fieldErrors: CartaFieldErrors = {};
  const errNombre = validarCampoNombre(nombre);
  const errCiudad = validarCampoCiudad(ciudad);
  const errCarta = validarCampoCarta(carta);

  if (errNombre) fieldErrors.nombre = errNombre;
  if (errCiudad) fieldErrors.ciudad = errCiudad;
  if (errCarta) fieldErrors.carta = errCarta;

  if (errNombre || errCiudad || errCarta) {
    return {
      ok: false,
      fieldErrors,
      error: errNombre ?? errCiudad ?? errCarta ?? "Revisa los campos del formulario.",
    };
  }

  return {
    ok: true,
    datos: { nombre, ciudad, carta },
    fieldErrors: {},
  };
}

// Rate limiter en memoria por IP (ventana deslizante)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 8;

const globalForRateLimit = globalThis as typeof globalThis & {
  __rateLimitSanta?: Map<string, number[]>;
};

function getRateLimitMap(): Map<string, number[]> {
  if (!globalForRateLimit.__rateLimitSanta) {
    globalForRateLimit.__rateLimitSanta = new Map<string, number[]>();
  }
  return globalForRateLimit.__rateLimitSanta;
}

export function obtenerIpCliente(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

export function verificarRateLimit(ip: string): {
  permitido: boolean;
  retryAfterSec: number;
} {
  const ahora = Date.now();
  const mapa = getRateLimitMap();
  const timestamps = (mapa.get(ip) ?? []).filter(
    (ts) => ahora - ts < RATE_LIMIT_WINDOW_MS
  );

  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const masAntiguo = timestamps[0] ?? ahora;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((RATE_LIMIT_WINDOW_MS - (ahora - masAntiguo)) / 1000)
    );
    mapa.set(ip, timestamps);
    return { permitido: false, retryAfterSec };
  }

  timestamps.push(ahora);
  mapa.set(ip, timestamps);

  // Limpieza simple para evitar crecimiento ilimitado en memoria
  if (mapa.size > 1000) {
    for (const [clave, lista] of mapa.entries()) {
      const recientes = lista.filter((ts) => ahora - ts < RATE_LIMIT_WINDOW_MS);
      if (recientes.length === 0) {
        mapa.delete(clave);
      }
    }
  }

  return { permitido: true, retryAfterSec: 0 };
}
