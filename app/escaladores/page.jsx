import Escaladores from '@/components/templates/escalador/Escaladores';
import { requireSession } from '@/lib/session';
import { buscarEscaladores, leerConexiones } from '@/lib/server/escaladores';

export const metadata = { title: 'Escaladores · Vertical Hub' };

const VISTAS = ['buscar', 'siguiendo', 'seguidores'];

export default async function EscaladoresPage({ searchParams }) {
  const params = await searchParams;
  const ver = VISTAS.includes(params.ver) ? params.ver : 'buscar';
  const q = typeof params.q === 'string' ? params.q.slice(0, 60).trim() : '';

  const session = await requireSession(undefined, '/escaladores');
  const [conexiones, resultados] = await Promise.all([
    leerConexiones(session.uid),
    ver === 'buscar' && q ? buscarEscaladores(session.uid, q) : Promise.resolve([]),
  ]);
  return <Escaladores lectorUid={session.uid} ver={ver} q={q} resultados={resultados} {...conexiones} />;
}
