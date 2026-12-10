import 'server-only';
import { adminDb } from '@/lib/firebase-admin';

// Photo credits of the published gyms, for /creditos. One read per gym (15 today), cached by the page.

export async function leerCreditos() {
  const snap = await adminDb().collection('rocodromos').where('estado', '==', 'publicado').get();
  return snap.docs
    .filter((g) => g.get('foto')?.url)
    .map((g) => {
      const f = g.get('foto');
      return {
        gymId: g.id,
        nombre: g.get('nombre'),
        ciudad: g.get('ciudad'),
        tipo: g.get('tipo'),
        foto: {
          url: f.urlPequena ?? f.url,
          autor: f.autor,
          licencia: f.licencia,
          licenciaUrl: f.licenciaUrl ?? null,
          fuenteUrl: f.fuenteUrl,
          ilustrativa: Boolean(f.ilustrativa),
        },
      };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}
