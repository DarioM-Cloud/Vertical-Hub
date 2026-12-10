import Link from 'next/link';
import { Search } from 'lucide-react';
import Migas, { INICIO } from '@/components/_base/ui/migas';
import ListaEscaladores from './ListaEscaladores';
import styles from './escalador.module.scss';

const PESTANAS = [
  { id: 'buscar', texto: 'Buscar' },
  { id: 'siguiendo', texto: 'Siguiendo' },
  { id: 'seguidores', texto: 'Seguidores' },
];

/** Climbers directory: search by name, whom you follow and who follows you. */
export default function Escaladores({ lectorUid, ver, q, resultados, siguiendo, seguidores }) {
  return (
    <main className={styles.pagina}>
      <Migas items={[INICIO, { texto: 'Escaladores' }]} />
      <section className={styles.tarjeta}>
        <h1 className={styles.nombre}>Escaladores</h1>
        <p className={styles.nota}>
          Sigue a otros escaladores para ver su nivel, su progreso y su cuadernillo. Los perfiles privados
          tienen que aceptar tu solicitud.
        </p>

        <nav className={styles.pestanas} aria-label="Secciones">
          {PESTANAS.map((p) => (
            <Link key={p.id} href={p.id === 'buscar' ? '/escaladores' : `/escaladores?ver=${p.id}`}
              aria-current={ver === p.id ? 'page' : undefined}>
              {p.texto}
              {p.id === 'siguiendo' && ` (${siguiendo.length})`}
              {p.id === 'seguidores' && ` (${seguidores.length})`}
            </Link>
          ))}
        </nav>

        {ver === 'buscar' && (
          <>
            <form className={styles.buscador} role="search" action="/escaladores">
              <label htmlFor="buscar-escalador" className="sr-only" style={{ position: 'absolute', left: '-9999px' }}>
                Nombre del escalador
              </label>
              <input id="buscar-escalador" name="q" type="search" defaultValue={q} minLength={2} maxLength={60}
                placeholder="Busca por nombre (mínimo 2 letras)" autoComplete="off" />
              <button type="submit" className={styles.boton}><Search size={16} aria-hidden="true" /> Buscar</button>
            </form>
            {q ? (
              <ListaEscaladores escaladores={resultados} lectorUid={lectorUid}
                vacio={`Nadie cuyo nombre empiece por «${q}».`} />
            ) : (
              <p className={styles.vacio}>Escribe el principio de un nombre para buscar.</p>
            )}
          </>
        )}

        {ver === 'siguiendo' && (
          <ListaEscaladores escaladores={siguiendo} lectorUid={lectorUid}
            vacio="Todavía no sigues a nadie. Búscalos en la pestaña Buscar." />
        )}

        {ver === 'seguidores' && (
          <ListaEscaladores escaladores={seguidores} modo="seguidor" lectorUid={lectorUid}
            vacio="Todavía no te sigue nadie." />
        )}
      </section>
    </main>
  );
}
