import { Flame, Repeat2, Sparkles } from 'lucide-react';
import Grado from '@/components/_base/ui/grado';
import { BarraAnimada, Contador } from '@/components/_base/ui/efectos';
import styles from './tarjetaVia.module.scss';

const TIPO = { boulder: 'Bloque', deportiva: 'Cuerda' };

/**
 * One route in a "most repeated" ranking. `maximo` is the top count of the list, so the bar shows
 * how close this route is to the first one. `gym` is shown when the list mixes gyms.
 */
export default function TarjetaVia({ via, posicion, maximo, gym }) {
  const lider = posicion === 1;
  return (
    <div className={`${styles.tarjeta} ${lider ? styles.lider : ''}`}>
      <div className={styles.cabeza}>
        <span className={styles.posicion}>
          {lider && <Flame size={13} aria-hidden="true" />}#{posicion}
        </span>
        {via.nueva && <span className={styles.nueva}><Sparkles size={12} aria-hidden="true" /> Nueva</span>}
      </div>
      <p className={styles.grado}><Grado grado={via.grado} modalidad={via.modalidad} /></p>
      <p className={styles.detalle}>{[via.muro, gym, TIPO[via.modalidad]].filter(Boolean).join(' · ')}</p>
      {via.colorNombre && <p className={styles.presas}>Presas: {via.colorNombre.toLowerCase()}</p>}
      <div className={styles.pie}>
        <p className={styles.repeticiones}>
          <Repeat2 size={15} aria-hidden="true" />
          <Contador valor={via.repeticiones} /> {via.repeticiones === 1 ? 'repetición' : 'repeticiones'}
        </p>
        <BarraAnimada valor={via.repeticiones} max={maximo || via.repeticiones} etiqueta="Repeticiones frente a la más repetida"
          className={styles.barra} />
      </div>
    </div>
  );
}
