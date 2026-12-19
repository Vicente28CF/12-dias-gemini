"use client";

import Image from "next/image";
import { FormEvent, useEffect, useRef, useState } from "react";
import { Snowfall3D } from "@/components/Snowfall3D";
import type { CartaResumen } from "@/lib/santa";
import {
  MAX_CIUDAD_LENGTH,
  MAX_NOMBRE_LENGTH,
  validarCampoCarta,
  validarCampoCiudad,
  validarCampoNombre,
  type CartaFieldErrors,
} from "@/lib/security";

const MAX_CARTA_LENGTH = 500;

const SUGERENCIAS_RAPIDAS = [
  {
    etiqueta: "Deseos para mi familia",
    texto:
      "Querido Santa, este año deseo mucha salud, alegría y momentos inolvidables junto a mi familia.",
  },
  {
    etiqueta: "Saludo a los elfos y Rodolfo",
    texto:
      "¡Hola Santa! Mándale un abrazo enorme a los elfos del taller y dale una zanahoria extra a Rodolfo antes del viaje.",
  },
  {
    etiqueta: "Un año de aprendizaje",
    texto:
      "Gracias por la magia de esta Navidad. Me esforcé mucho este año y me encantaría encontrar una sorpresa especial bajo el árbol.",
  },
  {
    etiqueta: "Paz y esperanza",
    texto:
      "Querido Santa, mi mayor deseo para esta Nochebuena es que llegue paz, esperanza y mucho abrigo a todos los hogares.",
  },
];

const SUGERENCIAS_VISIBLES = 2;

type TabActiva = "postal" | "recientes";

/** Postal mostrada en la pestaña "Postal de Santa". */
type Postal = {
  id: string;
  nombre: string;
  ciudad: string;
  respuesta: string;
  creadaEn: string;
  /**
   * Texto original de la carta. Solo existe cuando la postal viene del
   * formulario; las cartas de `GET /api/cartas` no exponen ese campo.
   */
  carta?: string;
};

const formatoFecha = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const formatoRelativo = new Intl.RelativeTimeFormat("es-MX", {
  numeric: "auto",
});

function formatearFecha(iso: string): string {
  try {
    return formatoFecha.format(new Date(iso));
  } catch {
    return "";
  }
}

function formatearRelativo(iso: string): string {
  try {
    const minutos = Math.round(
      (Date.now() - new Date(iso).getTime()) / (1000 * 60)
    );
    if (!Number.isFinite(minutos)) return "";
    if (minutos < 1) return "ahora mismo";
    if (minutos < 60) return formatoRelativo.format(-minutos, "minute");
    const horas = Math.round(minutos / 60);
    if (horas < 24) return formatoRelativo.format(-horas, "hour");
    return formatoRelativo.format(-Math.round(horas / 24), "day");
  } catch {
    return "";
  }
}

function crearId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    try {
      return crypto.randomUUID();
    } catch {
      // continuar con el respaldo
    }
  }
  return `carta-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const ESTILO_CAMPO =
  "w-full rounded-xl border bg-[#fdf6ec] px-3.5 py-2.5 text-base text-[#241914] shadow-[inset_0_1px_2px_rgba(36,25,20,0.08)] outline-none transition placeholder:text-[#75604f] focus-visible:outline-2 focus-visible:outline-offset-2";

const ESTILO_FOCO = "focus-visible:outline-[#f5cb7a]";
const ESTILO_ERROR = "border-[#b91c1c] focus-visible:outline-[#fca5a5]";
const ESTILO_NORMAL = "border-[#d9c6ab]";

export default function Home() {
  const [nombre, setNombre] = useState("");
  const [ciudad, setCiudad] = useState("");
  const [carta, setCarta] = useState("");
  const [sitioWeb, setSitioWeb] = useState(""); // Honeypot anti-bots

  const [tabActiva, setTabActiva] = useState<TabActiva>("postal");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CartaFieldErrors>({});
  const [mostrarTodas, setMostrarTodas] = useState(false);
  const [anuncio, setAnuncio] = useState("");

  const [postalActual, setPostalActual] = useState<Postal | null>(null);
  const [cartasRecientes, setCartasRecientes] = useState<CartaResumen[]>([]);
  const [cargandoRecientes, setCargandoRecientes] = useState(true);

  const postalRef = useRef<HTMLElement | null>(null);

  async function cargarCartasRecientes() {
    try {
      const res = await fetch("/api/cartas", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { cartas?: CartaResumen[] };
      if (Array.isArray(data.cartas)) {
        setCartasRecientes(data.cartas);
      }
    } catch {
      // Silencioso en carga inicial para no interrumpir la experiencia
    } finally {
      setCargandoRecientes(false);
    }
  }

  useEffect(() => {
    void cargarCartasRecientes();
  }, []);

  // Llevamos la mirada a la postal en cuanto existe: en móvil, si no,
  // la respuesta aparece fuera de la pantalla.
  useEffect(() => {
    if (!postalActual) return;
    const nodo = postalRef.current;
    if (!nodo) return;
    nodo.scrollIntoView({ behavior: "smooth", block: "center" });
    nodo.focus({ preventScroll: true });
  }, [postalActual]);

  function aplicarSugerencia(texto: string) {
    setError(null);
    setFieldErrors((prev) => ({ ...prev, carta: undefined }));

    const actual = carta.trim();
    // Nunca pisamos lo escrito: si ya hay carta, la idea se suma al final.
    const siguiente = actual ? `${carta.trimEnd()}\n\n${texto}` : texto;
    setCarta(siguiente.slice(0, MAX_CARTA_LENGTH));
    setMostrarTodas(false);
    document.getElementById("carta")?.focus();
  }

  function validarFormularioCliente(): boolean {
    const errNombre = validarCampoNombre(nombre);
    const errCiudad = validarCampoCiudad(ciudad);
    const errCarta = validarCampoCarta(carta);

    const nuevosErrores: CartaFieldErrors = {
      ...(errNombre ? { nombre: errNombre } : {}),
      ...(errCiudad ? { ciudad: errCiudad } : {}),
      ...(errCarta ? { carta: errCarta } : {}),
    };

    setFieldErrors(nuevosErrores);
    if (errNombre || errCiudad || errCarta) {
      setError("Revisa los campos marcados antes de enviar tu carta.");
      const primerCampo = errNombre
        ? "nombre"
        : errCiudad
          ? "ciudad"
          : "carta";
      const nodo = document.getElementById(primerCampo);
      nodo?.scrollIntoView({ behavior: "smooth", block: "center" });
      nodo?.focus({ preventScroll: true });
      return false;
    }
    return true;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!validarFormularioCliente()) {
      return;
    }

    const nombreLimpio = nombre.trim();
    const ciudadLimpia = ciudad.trim();
    const cartaLimpia = carta.trim();

    setEnviando(true);
    setTabActiva("postal");
    setAnuncio("Enviando tu carta al Polo Norte…");

    try {
      const esperaMinima = new Promise((resolve) => setTimeout(resolve, 900));
      const [res] = await Promise.all([
        fetch("/api/carta", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nombre: nombreLimpio,
            ciudad: ciudadLimpia,
            carta: cartaLimpia,
            sitioWeb,
          }),
        }),
        esperaMinima,
      ]);

      const data = (await res.json()) as {
        respuesta?: string;
        carta?: CartaResumen | null;
        error?: string;
        fieldErrors?: CartaFieldErrors;
      };

      const respuesta =
        typeof data.respuesta === "string" ? data.respuesta.trim() : "";

      if (!res.ok || !respuesta) {
        if (data.fieldErrors) {
          setFieldErrors(data.fieldErrors);
        }
        const mensaje =
          data.error ?? "No pudimos entregar tu carta. Inténtalo de nuevo.";
        setError(mensaje);
        setAnuncio(mensaje);
        return;
      }

      // Si Firestore no guardó, armamos el resumen en el cliente para que la
      // postal salga igual (el id real llegará en la próxima carga).
      const resumen: CartaResumen =
        data.carta && data.carta.respuesta
          ? data.carta
          : {
              id: crearId(),
              nombre: nombreLimpio,
              ciudad: ciudadLimpia,
              respuesta,
              createdAt: new Date().toISOString(),
            };

      const postal: Postal = {
        ...resumen,
        creadaEn: resumen.createdAt,
        carta: cartaLimpia,
      };

      setPostalActual(postal);
      setCartasRecientes((prev) => [resumen, ...prev].slice(0, 20));
      setFieldErrors({});
      setAnuncio(`Santa respondió a ${postal.nombre}. Tu postal ya está lista.`);
    } catch {
      const mensaje =
        "Ocurrió un problema de conexión con el Polo Norte. Intenta nuevamente.";
      setError(mensaje);
      setAnuncio(mensaje);
    } finally {
      setEnviando(false);
    }
  }

  const caracteresRestantes = MAX_CARTA_LENGTH - carta.length;
  const sugerencias = mostrarTodas
    ? SUGERENCIAS_RAPIDAS
    : SUGERENCIAS_RAPIDAS.slice(0, SUGERENCIAS_VISIBLES);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[radial-gradient(ellipse_at_25%_30%,_#a61419_0%,_#6b0c10_46%,_#2b0406_82%,_#100203_100%)] text-[#fffaf2]">
      {/* Nieve únicamente de fondo, detrás de todo el contenido */}
      <Snowfall3D />

      <div className="relative z-10">
        <header className="mx-auto max-w-6xl px-3.5 pt-4 sm:px-6 sm:pt-6 lg:px-8">
          <div className="relative overflow-hidden rounded-2xl border border-white/20 shadow-[0_18px_44px_rgba(0,0,0,0.45)] sm:rounded-3xl">
            <div className="relative min-h-[200px] sm:min-h-[250px] lg:min-h-[290px]">
              <Image
                src="/images/banner-polo-norte-mobile.jpg"
                alt="Buzón navideño del Polo Norte rodeado de pinos nevados"
                fill
                priority
                sizes="(max-width: 639px) 100vw, 1px"
                className="object-cover object-[50%_62%] sm:hidden"
              />
              <Image
                src="/images/banner-polo-norte.jpg"
                alt="Buzón navideño del Polo Norte rodeado de pinos nevados"
                fill
                priority
                sizes="(min-width: 640px) 100vw, 1px"
                className="hidden object-cover object-center sm:block"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#140203]/95 via-[#140203]/45 to-[#140203]/15 sm:bg-gradient-to-l sm:from-[#140203]/90 sm:via-[#140203]/40 sm:to-[#140203]/10"
              />

              {/* Sello de matasellos: vive en la esquina, no encima del titular */}
              <p className="absolute left-3.5 top-3.5 z-10 inline-flex max-w-[62%] -rotate-3 items-center gap-2 rounded-md border-2 border-dashed border-[#f5cb7a]/70 bg-black/55 px-2.5 py-1.5 text-[11px] font-semibold uppercase leading-tight tracking-[0.14em] text-[#f7d99b] shadow-[0_2px_10px_rgba(0,0,0,0.45)] sm:left-6 sm:top-5 sm:px-3">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#f5cb7a]/85"
                />
                Servicio Postal del Polo Norte
              </p>

              <div className="relative z-10 flex min-h-[200px] flex-col justify-end p-5 sm:min-h-[250px] sm:items-end sm:justify-center sm:p-9 lg:min-h-[290px] lg:p-11">
                <div className="max-w-lg sm:text-right">
                  <h1 className="mt-3 font-serif text-[1.9rem] font-bold leading-[1.08] text-[#fffaf2] [text-wrap:balance] sm:text-4xl lg:text-[3.25rem]">
                    La Correspondencia de Santa
                  </h1>
                  <p className="mt-2 max-w-md text-[13px] leading-relaxed text-[#f3eadb] [text-wrap:pretty] sm:ml-auto sm:text-[15px]">
                    Escribe tu carta navideña y recibe una postal personalizada
                    directo desde el taller de Santa Claus.
                  </p>
                </div>
              </div>
            </div>
            <div className="h-1.5 w-full airmail-border" aria-hidden="true" />
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-3.5 py-5 sm:px-6 sm:py-8 lg:px-8">
          <p className="sr-only" role="status" aria-live="polite">
            {anuncio}
          </p>

          <div className="grid grid-cols-1 gap-5 sm:gap-7 lg:grid-cols-12 lg:items-stretch">
            {/* Formulario */}
            <section
              aria-labelledby="titulo-formulario"
              className="rounded-2xl border border-white/15 bg-[#3a0608]/75 p-4 shadow-[0_18px_40px_rgba(0,0,0,0.4)] backdrop-blur-sm sm:rounded-3xl sm:p-7 lg:col-span-5 lg:self-start"
            >
              <div className="mb-5 flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#f5cb7a]/25 bg-[#7f1d1d] text-base text-[#f7d99b]"
                >
                  ✉
                </span>
                <div>
                  <h2
                    id="titulo-formulario"
                    className="font-serif text-xl font-bold text-[#fffaf2] sm:text-2xl"
                  >
                    Escribe tu carta
                  </h2>
                  <p className="text-[13px] text-[#f0dcc6]/85">
                    Tres datos y tu carta.
                  </p>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-5 rounded-xl border border-[#fca5a5]/35 bg-[#7f1d1d]/60 px-3.5 py-2.5 text-[13px] font-medium text-[#fee2e2]"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {/* Campo honeypot oculto para bloquear bots */}
                <div className="hidden" aria-hidden="true">
                  <label htmlFor="sitioWeb">Sitio web</label>
                  <input
                    id="sitioWeb"
                    name="sitioWeb"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={sitioWeb}
                    onChange={(e) => setSitioWeb(e.target.value)}
                  />
                </div>

                <div>
                  <label
                    htmlFor="nombre"
                    className="mb-1.5 block text-[13px] font-semibold text-[#f7e9d7]"
                  >
                    Tu nombre
                  </label>
                  <input
                    id="nombre"
                    name="nombre"
                    type="text"
                    required
                    minLength={2}
                    maxLength={MAX_NOMBRE_LENGTH}
                    autoComplete="name"
                    aria-invalid={Boolean(fieldErrors.nombre)}
                    aria-describedby={
                      fieldErrors.nombre ? "error-nombre" : undefined
                    }
                    value={nombre}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNombre(val);
                      if (fieldErrors.nombre) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          nombre: validarCampoNombre(val),
                        }));
                      }
                      if (error) setError(null);
                    }}
                    onBlur={() =>
                      setFieldErrors((prev) => ({
                        ...prev,
                        nombre: validarCampoNombre(nombre),
                      }))
                    }
                    placeholder="Ej. Sofía"
                    className={`${ESTILO_CAMPO} ${ESTILO_FOCO} ${
                      fieldErrors.nombre ? ESTILO_ERROR : ESTILO_NORMAL
                    }`}
                  />
                  {fieldErrors.nombre && (
                    <p
                      id="error-nombre"
                      className="mt-1.5 text-[13px] font-medium text-[#fecaca]"
                    >
                      {fieldErrors.nombre}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="ciudad"
                    className="mb-1.5 block text-[13px] font-semibold text-[#f7e9d7]"
                  >
                    Tu ciudad
                  </label>
                  <input
                    id="ciudad"
                    name="ciudad"
                    type="text"
                    required
                    minLength={2}
                    maxLength={MAX_CIUDAD_LENGTH}
                    autoComplete="address-level2"
                    aria-invalid={Boolean(fieldErrors.ciudad)}
                    aria-describedby={
                      fieldErrors.ciudad ? "error-ciudad" : undefined
                    }
                    value={ciudad}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCiudad(val);
                      if (fieldErrors.ciudad) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          ciudad: validarCampoCiudad(val),
                        }));
                      }
                      if (error) setError(null);
                    }}
                    onBlur={() =>
                      setFieldErrors((prev) => ({
                        ...prev,
                        ciudad: validarCampoCiudad(ciudad),
                      }))
                    }
                    placeholder="Ej. Monterrey"
                    className={`${ESTILO_CAMPO} ${ESTILO_FOCO} ${
                      fieldErrors.ciudad ? ESTILO_ERROR : ESTILO_NORMAL
                    }`}
                  />
                  {fieldErrors.ciudad && (
                    <p
                      id="error-ciudad"
                      className="mt-1.5 text-[13px] font-medium text-[#fecaca]"
                    >
                      {fieldErrors.ciudad}
                    </p>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <label
                      htmlFor="carta"
                      className="block text-[13px] font-semibold text-[#f7e9d7]"
                    >
                      Tu carta para Santa
                    </label>
                    <span
                      id="contador-carta"
                      className={`text-[12px] font-medium tabular-nums ${
                        caracteresRestantes < 40
                          ? "text-[#fca5a5]"
                          : "text-[#f0dcc6]/75"
                      }`}
                    >
                      {caracteresRestantes < 40
                        ? `Quedan ${caracteresRestantes} letras`
                        : `${carta.length} / ${MAX_CARTA_LENGTH}`}
                    </span>
                  </div>

                  <div className="mb-2.5">
                    <div className="mb-2 flex items-baseline justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#f5cb7a]">
                        ¿No sabes cómo empezar?
                      </p>
                      {!mostrarTodas && (
                        <button
                          type="button"
                          onClick={() => setMostrarTodas(true)}
                          className={`rounded-sm text-[11px] font-semibold text-[#f0dcc6]/80 underline decoration-[#f0dcc6]/40 underline-offset-[3px] transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 ${ESTILO_FOCO}`}
                        >
                          Más ideas
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {sugerencias.map((sugerencia) => (
                        <button
                          key={sugerencia.etiqueta}
                          type="button"
                          onClick={() => aplicarSugerencia(sugerencia.texto)}
                          className={`rounded-full border border-white/25 bg-white/[0.08] px-3 py-1.5 text-[12px] font-medium text-[#f7e9d7] transition hover:border-[#f5cb7a]/70 hover:bg-white/[0.16] focus-visible:outline-2 focus-visible:outline-offset-2 ${ESTILO_FOCO}`}
                        >
                          {sugerencia.etiqueta}
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea
                    id="carta"
                    name="carta"
                    required
                    rows={4}
                    minLength={10}
                    maxLength={MAX_CARTA_LENGTH}
                    aria-invalid={Boolean(fieldErrors.carta)}
                    aria-describedby={`contador-carta${
                      fieldErrors.carta ? " error-carta" : ""
                    }`}
                    value={carta}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCarta(val);
                      if (fieldErrors.carta) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          carta: validarCampoCarta(val),
                        }));
                      }
                      if (error) setError(null);
                    }}
                    onBlur={() =>
                      setFieldErrors((prev) => ({
                        ...prev,
                        carta: validarCampoCarta(carta),
                      }))
                    }
                    placeholder="Ej. Querido Santa, este año aprendí a andar en bici y deseo…"
                    className={`papel-rayado w-full resize-y rounded-xl border px-3.5 py-2.5 font-serif text-[17px] leading-7 text-[#241914] shadow-[inset_0_1px_2px_rgba(36,25,20,0.08)] outline-none transition placeholder:font-sans placeholder:text-[15px] placeholder:text-[#75604f] focus-visible:outline-2 focus-visible:outline-offset-2 ${ESTILO_FOCO} ${
                      fieldErrors.carta ? ESTILO_ERROR : ESTILO_NORMAL
                    }`}
                  />
                  {fieldErrors.carta && (
                    <p
                      id="error-carta"
                      className="mt-1.5 text-[13px] font-medium text-[#fecaca]"
                    >
                      {fieldErrors.carta}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={enviando}
                  className={`group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl border border-[#7f1d1d] bg-[#9b1c1c] px-5 py-3.5 text-[15px] font-semibold text-white shadow-[0_8px_20px_rgba(0,0,0,0.35)] outline-none transition hover:bg-[#a92323] hover:shadow-[0_12px_26px_rgba(0,0,0,0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:bg-[#9b1c1c] ${ESTILO_FOCO}`}
                >
                  <span
                    aria-hidden="true"
                    className="btn-snow-overlay pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-active:opacity-100"
                  />
                  <span className="relative z-10">
                    {enviando
                      ? "Enviando al Polo Norte…"
                      : "Enviar carta al Polo Norte"}
                  </span>
                </button>
              </form>
            </section>

            {/* Buzón */}
            <section
              aria-labelledby="titulo-buzon"
              className="rounded-2xl border border-white/15 bg-[#3a0608]/70 p-4 shadow-[0_18px_40px_rgba(0,0,0,0.4)] backdrop-blur-sm sm:rounded-3xl sm:p-7 lg:col-span-7 lg:flex lg:flex-col"
            >
              <div className="mb-5 flex flex-col gap-3 border-b border-white/15 pb-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2
                    id="titulo-buzon"
                    className="font-serif text-xl font-bold text-[#fffaf2] sm:text-2xl"
                  >
                    Buzón postal
                  </h2>
                  <p className="text-[13px] text-[#f0dcc6]/80">
                    Tu postal y las cartas de otros niños
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Vistas del buzón"
                  className="grid w-full grid-cols-2 gap-1 rounded-xl border border-white/15 bg-black/25 p-1 sm:inline-flex sm:w-auto"
                >
                  <button
                    type="button"
                    aria-pressed={tabActiva === "postal"}
                    onClick={() => setTabActiva("postal")}
                    className={`rounded-lg px-3 py-2 text-[13px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 ${ESTILO_FOCO} ${
                      tabActiva === "postal"
                        ? "bg-white/15 text-white shadow-[inset_0_-2px_0_0_#f5cb7a]"
                        : "text-[#f0dcc6]/90 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    Postal de Santa
                  </button>
                  <button
                    type="button"
                    aria-pressed={tabActiva === "recientes"}
                    onClick={() => setTabActiva("recientes")}
                    className={`rounded-lg px-3 py-2 text-[13px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 ${ESTILO_FOCO} ${
                      tabActiva === "recientes"
                        ? "bg-white/15 text-white shadow-[inset_0_-2px_0_0_#f5cb7a]"
                        : "text-[#f0dcc6]/90 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    Cartas recientes ({cartasRecientes.length})
                  </button>
                </div>
              </div>

              {tabActiva === "postal" ? (
                <div className="lg:flex lg:flex-1 lg:flex-col lg:justify-center">
                  {enviando ? (
                    <div
                      role="status"
                      aria-live="polite"
                      className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-white/15 bg-black/20 px-4 py-8 text-center sm:px-6"
                    >
                      <div className="relative mb-5 aspect-[4/3] w-full max-w-xs overflow-hidden rounded-lg border border-[#f5cb7a]/40 shadow-[0_16px_34px_rgba(0,0,0,0.45)] sm:max-w-sm">
                        <Image
                          src="/images/elfos-entregando.jpg"
                          alt="Elfos depositando tu carta en el buzón de Santa"
                          fill
                          sizes="(max-width: 640px) 85vw, 384px"
                          className="animate-elf-showcase object-cover"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#140203]/50 via-transparent to-transparent"
                        />
                      </div>

                      <p className="font-serif text-xl font-bold text-[#fffaf2] sm:text-2xl">
                        Los elfos están entregando tu carta…
                      </p>
                      <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-[#f0dcc6]/90">
                        El trineo está cruzando la nieve hacia el taller del Polo
                        Norte para traer tu postal de regreso.
                      </p>

                      <div
                        aria-hidden="true"
                        className="mt-5 h-1.5 w-full max-w-[240px] overflow-hidden rounded-full bg-white/15"
                      >
                        <div className="animate-reparto h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-[#f5cb7a] to-transparent" />
                      </div>
                      <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#f0dcc6]/55">
                        Puede tardar unos segundos
                      </p>
                    </div>
                  ) : postalActual ? (
                    <article
                      ref={postalRef}
                      tabIndex={-1}
                      className="postal-print airmail-border -rotate-[0.4deg] rounded-lg p-1.5 shadow-[0_24px_50px_rgba(0,0,0,0.45)] outline-none"
                    >
                      <div className="papel relative overflow-hidden rounded-sm px-5 py-6 text-[#241914] sm:px-9 sm:py-8">
                        <div
                          aria-hidden="true"
                          className="absolute right-3 top-3 flex w-20 rotate-3 flex-col items-center rounded-sm border-2 border-dashed border-[#c9b49a] bg-[#fffdf7] px-1 py-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.12)] sm:right-4 sm:top-4 sm:w-24"
                        >
                          <span className="text-[7px] font-bold uppercase tracking-[0.12em] text-[#9b1c1c] sm:text-[8px]">
                            Polo Norte
                          </span>
                          <Image
                            src="/images/santa-sello.png"
                            alt=""
                            width={72}
                            height={72}
                            className="my-0.5 h-10 w-10 object-contain sm:h-12 sm:w-12"
                          />
                          <span className="text-[7px] font-semibold uppercase tracking-[0.08em] text-[#7f1d1d] sm:text-[8px]">
                            Correo Aéreo
                          </span>
                        </div>

                        <header className="mb-5 border-b border-[#e3d3bd] pb-4 pr-24 sm:pr-32">
                          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#9b1c1c]">
                            Postal oficial del Polo Norte
                          </p>
                          <h3 className="mt-1.5 font-serif text-2xl font-bold leading-tight text-[#1f1410] [text-wrap:balance] sm:text-[1.75rem]">
                            Para {postalActual.nombre}
                          </h3>
                          <p className="mt-1 text-[13px] font-medium text-[#6a564a]">
                            Destino: {postalActual.ciudad}
                          </p>
                        </header>

                        <div className="max-w-[62ch] whitespace-pre-line font-serif text-[17px] leading-[1.75] text-[#2a1d16] sm:text-[18px]">
                          {postalActual.respuesta}
                        </div>

                        {postalActual.carta && (
                          <div className="mt-6 max-w-[62ch] -rotate-[0.5deg] rounded-sm border border-[#e0cdb2] bg-[#f6ebd9] p-4 shadow-[0_2px_0_rgba(0,0,0,0.05)]">
                            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#8a6f56]">
                              Tu carta enviada
                            </p>
                            <p className="mt-1.5 font-serif text-[15px] italic leading-[1.7] text-[#433025]">
                              “{postalActual.carta}”
                            </p>
                          </div>
                        )}

                        <div className="no-print mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-[#e3d3bd] pt-4">
                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="rounded-lg border border-[#c9b49a] bg-white/70 px-3.5 py-2 text-[13px] font-semibold text-[#6b2a1f] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b1c1c]"
                          >
                            Imprimir postal
                          </button>
                          <span className="text-[12px] text-[#8a6f56]">
                            Recibida el {formatearFecha(postalActual.creadaEn)}
                          </span>
                        </div>
                      </div>
                    </article>
                  ) : (
                    <div>
                      <div className="papel rounded-lg px-5 py-6 text-[#241914] sm:px-8">
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#9b1c1c]">
                            Así responde Santa
                          </p>
                          <span className="rounded-full bg-[#9b1c1c]/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#9b1c1c]">
                            Ejemplo
                          </span>
                        </div>
                        <h3 className="font-serif text-xl font-bold leading-tight text-[#1f1410]">
                          Para Lucía
                        </h3>
                        <p className="mt-2 text-[12px] font-medium text-[#6a564a]">
                          Destino: Guadalajara
                        </p>
                        <p className="mt-3 max-w-[52ch] font-serif text-[16px] leading-[1.7] text-[#3d2b22]">
                          «Querida Lucía: mis elfos me contaron que este año
                          ayudaste en casa y cuidaste a tu hermanita. Por eso tu
                          nombre ya está escrito en la lista dorada. Deja una
                          zanahoria para Rodolfo, abrígate bien y no te duermas
                          demasiado tarde…»
                        </p>
                      </div>
                      <p className="mt-4 text-center text-[13px] text-[#f0dcc6]/80 [text-wrap:pretty]">
                        Escribe tu carta y envía: Santa te responderá aquí
                        mismo.
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="lg:flex-1">
                  {cargandoRecientes ? (
                    <p className="py-12 text-center text-[13px] text-[#f0dcc6]/80">
                      Abriendo el buzón…
                    </p>
                  ) : cartasRecientes.length === 0 ? (
                    <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-white/25 bg-black/15 px-6 py-12 text-center">
                      <p className="font-serif text-lg font-semibold text-[#fffaf2]">
                        Aún no hay cartas en el buzón
                      </p>
                      <p className="mt-2 max-w-sm text-[13px] text-[#f0dcc6]/85">
                        Sé la primera persona en enviar su carta al Polo Norte.
                      </p>
                    </div>
                  ) : (
                    <ul className="space-y-3">
                      {cartasRecientes.map((item) => (
                        <li
                          key={item.id}
                          className="rounded-xl border border-white/12 bg-white/[0.06] p-4 transition hover:border-[#f5cb7a]/40 hover:bg-white/[0.09]"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                            <p className="font-serif text-[17px] font-bold text-[#fffaf2]">
                              {item.nombre}
                            </p>
                            <p
                              className="text-[12px] text-[#f0dcc6]/65"
                              title={formatearFecha(item.createdAt)}
                            >
                              {formatearRelativo(item.createdAt)}
                            </p>
                          </div>
                          <p className="text-[12px] font-medium text-[#f5cb7a]/90">
                            Desde {item.ciudad}
                          </p>
                          <p className="mt-2.5 line-clamp-3 font-serif text-[14px] leading-relaxed text-[#f0e3d3]">
                            “{item.respuesta}”
                          </p>
                          <div className="mt-3 flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setPostalActual({
                                  ...item,
                                  creadaEn: item.createdAt,
                                });
                                setTabActiva("postal");
                              }}
                              className={`rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-[12px] font-semibold text-white transition hover:border-[#f5cb7a]/60 hover:bg-[#9b1c1c] focus-visible:outline-2 focus-visible:outline-offset-2 ${ESTILO_FOCO}`}
                            >
                              Ver postal
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          </div>
        </main>

        <footer className="mx-auto max-w-6xl px-3.5 pb-8 sm:px-6 lg:px-8">
          <div className="mx-auto h-px w-24 bg-white/15" />
          <p className="mx-auto mt-4 max-w-xl text-center text-[12px] leading-relaxed text-[#f0dcc6]/60">
            Hecho con cariño en el Polo Norte. Las cartas enviadas quedan en el
            buzón del taller para que otros niños las lean.
          </p>
        </footer>
      </div>
    </div>
  );
}

