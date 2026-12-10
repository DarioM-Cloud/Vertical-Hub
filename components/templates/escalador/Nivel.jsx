'use client';

import Grado from '@/components/_base/ui/grado';
import { NIVEL_MEJORES, avanceEnGrado } from '@/lib/nivel';
import styles from './escalador.module.scss';

const MODALIDADES = [
  { id: 'boulder', texto: 'Bloque' },
  { id: 'deportiva', texto: 'Cuerda' },
];

function TarjetaNivel({ modalidad, texto, nivel, propio }) {
  const pos = propio ? 'tu' : 'su';
  if (!nivel) {
    return (
      <div className={styles.nivel}>
        <p className={styles.nivelModalidad}>{texto}</p>
        <p className={styles.nivelDetalle}>Sin encadenes en los últimos 12 meses.</p>
      </div>
    );
  }
  const avance = Math.round(avanceEnGrado(nivel) * 100);
  return (
    <div className={styles.nivel}>
      <p className={styles.nivelModalidad}>{texto}</p>
      <p className={styles.nivelGrado}><Grado grado={nivel.grado} modalidad={modalidad} /></p>
      <div className={styles.barra} role="img"
        aria-label={`${avance} % del camino hacia el grado siguiente`}>
        <span style={{ width: `${avance}%` }} />
      </div>
      <p className={styles.nivelDetalle}>
        Media de {nivel.contadas === 1 ? `${pos} mejor encadene` : `${pos}s ${nivel.contadas} mejores encadenes`}
        {' · '}máximo <Grado grado={nivel.mejor} modalidad={modalidad} />
        {' · '}{nivel.encadenes} {nivel.encadenes === 1 ? 'encadene' : 'encadenes'} en 12 meses
      </p>
    </div>
  );
}

/** The level of each modality, with how it is calculated one click away. */
export default function Nivel({ nivel, propio = false }) {
  return (
    <section className={styles.tarjeta} aria-labelledby="nivel-titulo">
      <h2 id="nivel-titulo" className={styles.seccionTitulo}>Nivel</h2>
      <p className={styles.nota}>
        {propio ? 'Calculado con tu cuadernillo; se actualiza cada vez que apuntas una vía.'
          : 'Calculado con su cuadernillo.'}
      </p>
      <div className={styles.niveles}>
        {MODALIDADES.map((m) => (
          <TarjetaNivel key={m.id} modalidad={m.id} texto={m.texto} nivel={nivel?.[m.id]} propio={propio} />
        ))}
      </div>
      <details className={styles.explicacion}>
        <summary>¿Cómo se calcula?</summary>
        <p>
          Es la media de las {NIVEL_MEJORES} vías más difíciles encadenadas (a vista, flash o
          encadenada) en los últimos 12 meses, en cada modalidad por separado. Las vías con pegues no
          cuentan, y apuntar calentamientos fáciles no baja el nivel. La barra indica lo cerca que
          está el grado siguiente.
        </p>
      </details>
    </section>
  );
}
