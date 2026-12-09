import Portada from '@/components/templates/portada';
import { leerPortada } from '@/lib/server/portada';

// Read on the server and cached for five minutes: the home page costs about 30 Firestore reads
// per rebuild, not per visitor.
export const revalidate = 300;

export const metadata = {
  title: 'Vertical Hub · Rocódromos de España',
  description: 'Encuentra rocódromo en España y mira los próximos eventos de los rocódromos.',
};

export default async function HomePage() {
  const datos = await leerPortada();
  return <Portada {...datos} />;
}
