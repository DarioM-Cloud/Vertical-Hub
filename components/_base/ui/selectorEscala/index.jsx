'use client';

import { useEscala } from '@/hooks/useEscala';
import styles from './selectorEscala.module.scss';

const OPCIONES = [
  { id: 'francesa', texto: 'Francesa' },
  { id: 'v', texto: 'V' },
];

/** Switch between French (Fontainebleau) and V grades for boulders. Rope grades are always French. */
export default function SelectorEscala({ className = '' }) {
  const [escala, cambiar] = useEscala();
  return (
    <div className={`${styles.selector} ${className}`} role="group" aria-label="Escala de grados de bloque">
      <span className={styles.etiqueta} aria-hidden="true">Escala</span>
      {OPCIONES.map((o) => (
        <button
          key={o.id}
          type="button"
          className={styles.opcion}
          aria-pressed={escala === o.id}
          onClick={() => cambiar(o.id)}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}
