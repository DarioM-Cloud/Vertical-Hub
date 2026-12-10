import { calendarioIcsVarios, eventoParaIcs } from '@/lib/eventos';
import { leerEventosDelRocodromo } from '@/lib/server/evento';

// Calendar feed of one gym: every event, for Google Calendar, Outlook or a phone to subscribe to
// (webcal://). Public like the events themselves, and cached so polling apps cost no reads.
export const revalidate = 300;

// No gym is built ahead: each feed is made on its first request, then kept for `revalidate`.
// Without this, a dynamic segment makes the handler run (and read Firestore) on every poll.
export function generateStaticParams() {
  return [];
}

export async function GET(request, { params }) {
  const { id } = await params;
  const datos = await leerEventosDelRocodromo(id);
  if (!datos) return new Response('Not found', { status: 404 });
  const origen = new URL(request.url).origin;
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
