import { notFound, redirect } from 'next/navigation';
import PerfilEscalador from '@/components/templates/escalador/PerfilEscalador';
import { requireSession } from '@/lib/session';
import { leerEscalador } from '@/lib/server/escaladores';

// Another climber's page. Only for signed-in climbers: a profile is never public to the web,
// even when it is "public" inside Vertical Hub (docs/design.md §8).

export const metadata = { title: 'Escalador · Vertical Hub', robots: { index: false } };

export default async function EscaladorPage({ params }) {
  const { uid } = await params;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) notFound();
  const session = await requireSession(undefined, `/escaladores/${uid}`);
  if (uid === session.uid) redirect('/perfil');
  const datos = await leerEscalador(session.uid, uid);
  if (!datos) notFound();
  return <PerfilEscalador lectorUid={session.uid} {...datos} />;
}
