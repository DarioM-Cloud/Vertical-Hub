import { redirect } from 'next/navigation';
import { adminDb } from '@/lib/firebase-admin';
import { enZona } from '@/lib/aforo';
import MiPerfil from '@/components/templates/escalador/MiPerfil';
import TuCuenta from '@/components/templates/escalador/TuCuenta';
import { requireSession } from '@/lib/session';
import { leerEnlace, leerEventosGuardados } from '@/lib/server/calendario';
import { leerMiPerfil } from '@/lib/server/escaladores';

// Own profile, rendered on the server for the signed-in climber (docs/design.md §7.1).
// It reads with the Admin SDK, so the browser needs no access to the logbook or the follows.

export const metadata = { title: 'Mi perfil · Vertical Hub' };

export default async function PerfilPage({ searchParams }) {
  // Old links to other climbers (/perfil?id=…) now live at /escaladores/[id].
  const { id } = await searchParams;
  if (typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id)) redirect(`/escaladores/${id}`);

  const session = await requireSession(undefined, '/perfil');
  const ahora = new Date();
  const [datos, guardados, enlace] = await Promise.all([
    leerMiPerfil(session.uid),
    leerEventosGuardados(adminDb(), session.uid, ahora),
    leerEnlace(adminDb(), session.uid),
  ]);
  // A session without a profile document: the sign-up did not finish writing it.
  if (!datos) {
    return (
      <main style={{ maxWidth: 640, margin: '0 auto', padding: '48px 20px' }}>
        <h1>Tu perfil no está creado</h1>
        <p>El registro no terminó de guardarlo, o se empezó a borrar tu cuenta y no terminó. Cierra sesión y vuelve a registrarte, o escríbenos desde la página de privacidad.</p>
        <TuCuenta />
      </main>
    );
  }
  const calendario = { ...guardados, hoy: enZona(ahora).dia, enlace };
  return <MiPerfil uid={session.uid} {...datos} calendario={calendario} />;
}
