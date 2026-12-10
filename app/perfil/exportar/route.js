import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { getSession } from '@/lib/session';
import { exportarDatos } from '@/lib/server/cuenta';

// "Descargar mis datos" (docs/design.md §8, GDPR art. 15 and 20): everything stored about the
// signed-in climber as one JSON file. Personal data, so never cached and never indexed.
export const dynamic = 'force-dynamic';

const CABECERAS_PRIVADAS = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};

function datosDeAuth(usuario) {
  return {
    uid: usuario.uid,
    correo: usuario.email ?? null,
    correoVerificado: usuario.emailVerified,
    creadaEn: usuario.metadata.creationTime ? new Date(usuario.metadata.creationTime).toISOString() : null,
    ultimoAcceso: usuario.metadata.lastSignInTime ? new Date(usuario.metadata.lastSignInTime).toISOString() : null,
    proveedores: usuario.providerData.map((p) => p.providerId),
  };
}

export async function GET() {
  const session = await getSession();
  if (!session?.uid) {
    return Response.json({ error: 'unauthenticated' }, { status: 401, headers: CABECERAS_PRIVADAS });
  }

  const ahora = new Date();
  const cuenta = datosDeAuth(await adminAuth().getUser(session.uid));
  const datos = await exportarDatos(adminDb(), session.uid, { cuenta, ahora });
  const nombre = `vertical-hub-mis-datos-${ahora.toISOString().slice(0, 10)}.json`;

  return new Response(`${JSON.stringify(datos, null, 2)}\n`, {
    headers: {
      ...CABECERAS_PRIVADAS,
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${nombre}"`,
    },
  });
}
