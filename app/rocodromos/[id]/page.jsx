import { notFound } from 'next/navigation';
import FichaRocodromo from '@/components/templates/fichaRocodromo';
import { leerFicha } from '@/lib/server/ficha';

// Gym page, rendered on the server and cached for 5 minutes (docs/design.md §7): the hourly
// occupancy and the CMS changes show within minutes, and a busy page costs a few reads an hour.
export const revalidate = 300;

// No page is built ahead: each gym is rendered on its first visit and then served from the cache.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const ficha = await leerFicha(id);
  if (!ficha) return { title: 'Rocódromo no encontrado · Vertical Hub' };
  const { gym } = ficha;
  return {
    title: `${gym.nombre} · ${gym.ciudad} · Vertical Hub`,
    description: gym.tipo === 'demo'
      ? `${gym.nombre}: rocódromo de ejemplo, con vías, renovaciones, eventos y aforo de muestra.`
      : `${gym.nombre} en ${gym.ciudad}: dirección, modalidades y web oficial.`,
  };
}

export default async function RocodromoPage({ params }) {
  const { id } = await params;
  const ficha = await leerFicha(id);
  if (!ficha) notFound();
  return <FichaRocodromo {...ficha} />;
}
