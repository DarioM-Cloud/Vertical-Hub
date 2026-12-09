import TarjetaEvento from '@/components/_base/cards/tarjetaEvento';
import Carrusel from '@/components/_base/ui/carrusel';
import { Aparecer } from '@/components/_base/ui/efectos';
import styles from './portada.module.scss';

/** The next events as a small carousel; each card opens the event page. */
export default function EventosPortada({ eventos }) {
  return (
    <Carrusel etiqueta="Próximos eventos" columna="230px" columnaMovil="70%" cabecera={(
      <>
        <h2 id="eventos-titulo" className={styles.titulo}>
          Próximos eventos <span className={styles.ejemplo}>Ejemplo</span>
        </h2>
        <p className={styles.nota}>De los rocódromos de ejemplo: así se verá cuando los reales publiquen.</p>
      </>
    )}>
      {eventos.map((e, i) => (
        <li key={`${e.gymId}-${e.id}`}>
          <Aparecer indice={i} giro><TarjetaEvento evento={e} conGym compacta /></Aparecer>
        </li>
      ))}
    </Carrusel>
  );
}
