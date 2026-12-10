import { redirect } from 'next/navigation';
import MiPerfil from '@/components/templates/escalador/MiPerfil';
import { requireSession } from '@/lib/session';
import { leerMiPerfil } from '@/lib/server/escaladores';

// Own profile, rendered on the server for the signed-in climber (docs/design.md §7.1).
// It reads with the Admin SDK, so the browser needs no access to the logbook or the follows.

export const metadata = { title: 'Mi perfil · Vertical Hub' };

export default async function PerfilPage({ searchParams }) {
  // Old links to other climbers (/perfil?id=…) now live at /escaladores/[id].
  const { id } = await searchParams;
  if (typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id)) redirect(`/escaladores/${id}`);

  const session = await requireSession(undefined, '/perfil');
  const datos = await leerMiPerfil(session.uid);
  // A session without a profile document: the sign-up did not finish writing it.
  if (!datos) {
    return (
      <main style={{ maxWidth: 640, margin: '0 auto', padding: '48px 20px' }}>
        <h1>Tu perfil no está creado</h1>
        <p>El registro no terminó de guardarlo. Cierra sesión y vuelve a registrarte, o escríbenos desde la página de privacidad.</p>
      </main>
    );
  }
  return <MiPerfil uid={session.uid} {...datos} />;
}
