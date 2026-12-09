import { notFound } from 'next/navigation';
import DetalleEvento from '@/components/templates/detalleEvento';
import { leerEvento } from '@/lib/server/evento';

// Event page, rendered on the server and cached for 5 minutes like the gym page.
export const revalidate = 300;

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }) {
  const { id, eventoId } = await params;
  const datos = await leerEvento(id, eventoId);
  if (!datos) return { title: 'Evento no encontrado · Vertical Hub' };
  const { evento } = datos;
  return {
    title: `${evento.titulo} · ${evento.gym} · Vertical Hub`,
    description: `${evento.ejemplo ? 'Evento de ejemplo. ' : ''}${evento.mensaje}`.slice(0, 160),
  };
}

export default async function EventoPage({ params }) {
  const { id, eventoId } = await params;
  const datos = await leerEvento(id, eventoId);
  if (!datos) notFound();
  return <DetalleEvento {...datos} />;
}
