import { adminDb } from '@/lib/firebase-admin';
import { calendarioIcsVarios, eventoParaIcs } from '@/lib/eventos';
import { leerEventosGuardados, uidDeToken } from '@/lib/server/calendario';

// A climber's own calendar feed. Calendar apps fetch it without a session, so the secret token in
// the path is the only key (lib/server/calendario.js): never cached, never indexed.
export const dynamic = 'force-dynamic';

const CABECERAS_PRIVADAS = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };

export async function GET(request, { params }) {
  const { token } = await params;
  const db = adminDb();
  const uid = await uidDeToken(db, token);
  if (!uid) return new Response('Not found', { status: 404, headers: CABECERAS_PRIVADAS });

  const { eventos } = await leerEventosGuardados(db, uid, new Date(), { soloRecientes: true });
  const origen = new URL(request.url).origin;
  const ics = calendarioIcsVarios({
    nombre: 'Mi calendario · Vertical Hub',
    eventos: eventos.map((e) => eventoParaIcs(e, e.lugar, origen)),
  });
  return new Response(ics, {
    headers: {
      ...CABECERAS_PRIVADAS,
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="mi-calendario.ics"',
    },
  });
}
