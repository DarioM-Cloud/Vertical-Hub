import { calendarioIcsVarios, eventoParaIcs } from '@/lib/eventos';
import { leerEventosDelRocodromo } from '@/lib/server/evento';
import { origenDelSitio } from '@/lib/sitio';

// Calendar feed of one gym: every event, for Google Calendar, Outlook or a phone to subscribe to
// (webcal://). Public like the events themselves, and cached so polling apps cost no reads.
export const revalidate = 300;

// No gym is built ahead: each feed is made on its first request, then kept for `revalidate`.
// Without this, a dynamic segment makes the handler run (and read Firestore) on every poll.
export function generateStaticParams() {
  return [];
}

// The request is not read: a cached (static) handler may not touch request.url.
export async function GET(_request, { params }) {
  const { id } = await params;
  const datos = await leerEventosDelRocodromo(id);
  if (!datos) return new Response('Not found', { status: 404 });
  const origen = origenDelSitio();
  const ics = calendarioIcsVarios({
    nombre: `${datos.gym.nombre} · Vertical Hub`,
    eventos: datos.eventos.map((e) => eventoParaIcs(e, datos.gym, origen)),
  });
  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="${id}.ics"`,
    },
  });
}
