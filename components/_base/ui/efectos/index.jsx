'use client';

import { useEffect } from 'react';
import { sinMovimiento, useAlEntrar, useContador } from '@/hooks/useAlEntrar';
import styles from './efectos.module.scss';

/**
 * Wraps a card: it fades in when scrolled into view (staggered by `indice`) and, with `giro`,
 * tilts towards the mouse with a soft light under the pointer. Touch screens and reduced motion
 * get the card as it is.
 */
export function Aparecer({ children, indice = 0, giro = false, className = '' }) {
  const [ref] = useAlEntrar(0.15);

  useEffect(() => {
    const el = ref.current;
    if (!giro || !el || sinMovimiento()) return undefined;
    // Written straight to CSS variables: a re-render per mouse move would be wasted work.
    const mover = (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      el.style.setProperty('--giro-x', `${(0.5 - y) * 8}deg`);
      el.style.setProperty('--giro-y', `${(x - 0.5) * 10}deg`);
      el.style.setProperty('--luz-x', `${x * 100}%`);
      el.style.setProperty('--luz-y', `${y * 100}%`);
      el.dataset.giro = 'activo';
    };
    const soltar = () => {
      el.style.setProperty('--giro-x', '0deg');
      el.style.setProperty('--giro-y', '0deg');
      delete el.dataset.giro;
    };
    el.addEventListener('pointermove', mover);
    el.addEventListener('pointerleave', soltar);
    return () => {
      el.removeEventListener('pointermove', mover);
      el.removeEventListener('pointerleave', soltar);
    };
  }, [giro, ref]);

  return (
    <div ref={ref} className={`${styles.aparecer} ${giro ? styles.giro : ''} ${className}`}
      style={{ '--retraso': `${Math.min(indice, 6) * 70}ms` }}>
      {children}
    </div>
  );
}

/** A number that counts up the first time it is seen. Screen readers get the real value only. */
export function Contador({ valor }) {
  const [ref, visto] = useAlEntrar(0.5);
  const mostrado = useContador(valor, visto);
  return (
    <span ref={ref}>
      <span aria-hidden="true">{mostrado}</span>
      <span className={styles.srOnly}>{valor}</span>
    </span>
  );
}

/**
 * A progress bar that fills from the left the first time it is seen. The fill is always drawn
 * at its real width; the animation only scales it in.
 */
export function BarraAnimada({ valor, max, etiqueta, className = '', rellenoClassName = '' }) {
  const [ref, visto] = useAlEntrar(0.5);
  const porcentaje = max > 0 ? Math.max(2, Math.min(100, Math.round((valor / max) * 100))) : 0;
  return (
    <span ref={ref} className={`${styles.barra} ${className}`} role="meter" aria-valuemin={0}
      aria-valuemax={max} aria-valuenow={valor} aria-label={etiqueta}>
      <span className={`${styles.relleno} ${visto ? styles.llenar : ''} ${rellenoClassName}`}
        style={{ width: `${porcentaje}%` }} />
    </span>
  );
}
