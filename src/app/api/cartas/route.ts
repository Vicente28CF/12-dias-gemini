import { NextResponse } from "next/server";
import { connection } from "next/server";
import { obtenerCartasRecientesDeFirestore } from "@/lib/firestore";

/**
 * GET /api/cartas
 *
 * Devuelve las 20 cartas más recientes ordenadas por `createdAt`
 * descendente, con solo `id`, `nombre`, `ciudad`, `respuesta` y `createdAt`.
 *
 * `await connection()` cumple el rol de `export const dynamic = 'force-dynamic'`:
 * con `cacheComponents` habilitado Next 16 ya no soporta ese export en los
 * Route Handlers, y `connection()` obliga a ejecutar este handler en cada
 * request (ver `node_modules/next/dist/docs/app/api-reference/functions/connection.md`).
 */
export async function GET() {
  await connection();

  try {
    const cartas = await obtenerCartasRecientesDeFirestore();
    return NextResponse.json({ cartas }, { status: 200 });
  } catch (error) {
    // Lista vacía en vez de 500: la pestaña muestra su estado vacío.
    console.error(
      "[api/cartas] No se pudieron leer las cartas de Firestore.",
      error
    );
    return NextResponse.json({ cartas: [] }, { status: 200 });
  }
}
