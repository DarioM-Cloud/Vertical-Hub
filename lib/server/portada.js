import 'server-only';
import { adminDb } from '@/lib/firebase-admin';
import { esProximo, eventoPublico, porFecha } from '@/lib/server/evento';

// Home page data, read on the server and cached by the page (revalidate): the directory of
// published gyms and the next events. Occupancy and routes live on each gym's page.
// About 30 reads per rebuild.

const EVENTOS_MAX = 8;

export async function leerPortada(ahora = new Date()) {
  const db = adminDb();
  const snap = await db.collection('rocodromos').where('estado', '==', 'publicado').get();

  const gimnasios = snap.docs
    .map((g) => ({
      id: g.id,
      tipo: g.get('tipo'),
      nombre: g.get('nombre'),
      ciudad: g.get('ciudad'),
      provincia: g.get('provincia') ?? null,
      modalidades: g.get('modalidades') ?? [],
      lat: g.get('lat'),
      lng: g.get('lng'),
      foto: g.get('foto')?.url
        ? { url: g.get('foto').urlPequena ?? g.get('foto').url, ilustrativa: Boolean(g.get('foto').ilustrativa) }
        : null,
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  // Only gyms that publish content have events; today, the two example gyms.
  const conContenido = snap.docs.filter((g) => g.get('tipo') === 'demo');
  const avisos = await Promise.all(conContenido.map(async (g) => ({
    g,
    docs: (await g.ref.collection('avisos').where('tipo', '==', 'evento').get()).docs,
  })));

  const eventos = avisos
    .flatMap(({ g, docs }) => docs.map((a) => eventoPublico(g, a, ahora)))
    .filter((e) => e && esProximo(e, ahora))
    .sort(porFecha)
    .slice(0, EVENTOS_MAX);

  return {
    gimnasios,
    resumen: {
      reales: gimnasios.filter((g) => g.tipo === 'directorio').length,
      ejemplo: gimnasios.filter((g) => g.tipo === 'demo').length,
      ciudades: new Set(gimnasios.filter((g) => g.tipo === 'directorio').map((g) => g.ciudad)).size,
    },
    eventos,
  };
}
