import { calendarioIcs, eventoParaIcs } from '@/lib/eventos';
import { leerEvento } from '@/lib/server/evento';

// "Add to calendar": the event as an .ics file that Outlook, Google Calendar and phones open.
export const revalidate = 300;

export async function GET(request, { params }) {
  const { id, eventoId } = await params;
  const datos = await leerEvento(id, eventoId);
  if (!datos) return new Response('Not found', { status: 404 });
  const { evento, gym } = datos;

  const ics = calendarioIcs(eventoParaIcs(evento, gym, new URL(request.url).origin));

  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${eventoId}.ics"`,
    },
  });
}
