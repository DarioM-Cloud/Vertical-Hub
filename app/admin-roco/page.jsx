import { notFound } from 'next/navigation';
import PanelRocodromo from '@/components/templates/panelRocodromo';
import { leerPanel } from '@/lib/server/panel';
import { isStaff, requireSession } from '@/lib/session';

// Staff panel (docs/design.md §6.1): read on the server for the gym in the signed claim.
// Changes go through the server actions in lib/actions/cms.js, which refresh this page.
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Panel del rocódromo · Vertical Hub' };

export default async function AdminRocoPage() {
  const session = await requireSession(isStaff, '/admin-roco');
  const datos = await leerPanel(session.rocodromoId);
  if (!datos) notFound();
  return <PanelRocodromo {...datos} />;
}
