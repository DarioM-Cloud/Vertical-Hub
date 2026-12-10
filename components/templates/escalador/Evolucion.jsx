'use client';

import Grado from '@/components/_base/ui/grado';
import { mesCorto } from './textos';
import styles from './escalador.module.scss';

/** Sends per month and the hardest of each, for the last six months. */
export default function Evolucion({ meses }) {
  const maximo = Math.max(1, ...meses.map((m) => m.encadenes));
  const total = meses.reduce((s, m) => s + m.encadenes, 0);
  return (
    <section className={styles.tarjeta} aria-labelledby="evolucion-titulo">
      <h2 id="evolucion-titulo" className={styles.seccionTitulo}>Progreso</h2>
      <p className={styles.nota}>Encadenes de los últimos seis meses y el más difícil de cada mes.</p>
      {total === 0 ? (
        <p className={styles.vacio}>Todavía no hay encadenes en estos meses.</p>
      ) : (
        <ol className={styles.meses}>
          {meses.map((m) => (
            <li key={m.mes} className={styles.mes}>
              <span className={styles.mesNombre}>{mesCorto(m.mes)}</span>
              <span className={styles.mesBarra} aria-hidden="true">
                <span style={{ width: `${(m.encadenes / maximo) * 100}%` }} />
              </span>
              <span className={styles.mesDatos}>
                {m.encadenes} {m.encadenes === 1 ? 'encadene' : 'encadenes'}
                {m.boulder && <> · bloque <Grado grado={m.boulder} modalidad="boulder" /></>}
                {m.deportiva && <> · cuerda {m.deportiva}</>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
