import Creditos from '@/components/templates/creditos';
import { leerCreditos } from '@/lib/server/creditos';

// Credits change only when the photo script runs: an hour of cache is plenty.
export const revalidate = 3600;

export const metadata = {
  title: 'Créditos de las fotos · Vertical Hub',
  description: 'Autoría y licencia de las fotos que se usan en Vertical Hub.',
};

export default async function CreditosPage() {
  const creditos = await leerCreditos();
  return <Creditos creditos={creditos} />;
}
