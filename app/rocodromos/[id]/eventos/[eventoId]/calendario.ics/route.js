import { calendarioIcs, diaDelEvento } from '@/lib/eventos';
import { leerEvento } from '@/lib/server/evento';

// "Add to calendar": the event as an .ics file that Outlook, Google Calendar and phones open.
export const revalidate = 300;

export async function GET(request, { params }) {
  const { id, eventoId } = await params;
  const datos = await leerEvento(id, eventoId);
  if (!datos) return new Response('Not found', { status: 404 });
  const { evento, gym } = datos;

  const pagina = new URL(`/rocodromos/${id}/eventos/${eventoId}`, request.url).toString();
  const ics = calendarioIcs({
    uid: `${id}-${eventoId}@vertical-hub`,
    titulo: evento.titulo,
    descripcion: `${evento.ejemplo ? 'Evento de ejemplo. ' : ''}${evento.mensaje}\n\n${pagina}`,
    lugar: [gym.nombre, gym.direccion, gym.ciudad].filter(Boolean).join(', '),
    dia: diaDelEvento(evento.fechaEvento),
    horaInicio: evento.horaInicio,
    horaFin: evento.horaFin,
    url: pagina,
  });

  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${eventoId}.ics"`,
    },
  });
}
