import 'server-only';
import { FieldValue } from 'firebase-admin/firestore';
import { RESUMEN_COLECCION, RESUMEN_DOC, construirResumen } from '@/lib/resumen-muros';

const aPares = (snap) => snap.docs.map((d) => ({ id: d.id, data: d.data() }));

/** Reference to the summary document of a gym. */
export function refResumen(gymRef) {
  return gymRef.collection(RESUMEN_COLECCION).doc(RESUMEN_DOC);
}

/** Computes the wall summary from the collections: one read per wall and route. Writes nothing. */
export async function calcularResumen(gymRef) {
  const [sectores, vias] = await Promise.all([
    gymRef.collection('sectores').get(),
    gymRef.collection('vias').get(),
  ]);
  return construirResumen(aPares(sectores), aPares(vias));
}

/** Recomputes and stores the summary. Runs when staff change walls or routes, never on a visit. */
export async function reconstruirResumen(gymRef) {
  const resumen = await calcularResumen(gymRef);
  await refResumen(gymRef).set({ ...resumen, actualizadoEn: FieldValue.serverTimestamp() });
  return resumen;
}
