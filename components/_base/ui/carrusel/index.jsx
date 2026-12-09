'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import styles from './carrusel.module.scss';

/**
 * Horizontal list of cards: native scrolling with scroll snap, plus previous/next buttons next to
 * the section title. Every card is reachable by keyboard and by swiping; no library, no autoplay.
 * Children are the <li> items; `columna` and `columnaMovil` set the card width.
 */
export default function Carrusel({ cabecera, etiqueta, columna = '220px', columnaMovil = '78%', children }) {
  const pista = useRef(null);
  const listaId = useId();
  const [bordes, setBordes] = useState({ inicio: true, fin: false });

  const medir = useCallback(() => {
    const el = pista.current;
    if (!el) return;
    setBordes({
      inicio: el.scrollLeft <= 4,
      fin: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    const el = pista.current;
    if (!el) return undefined;
    // Measured after the first paint and on every scroll or resize, so the buttons know the ends.
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    el.addEventListener('scroll', medir, { passive: true });
    return () => {
      observador.disconnect();
      el.removeEventListener('scroll', medir);
    };
  }, [medir, children]);

  function mover(sentido) {
    const el = pista.current;
    if (!el) return;
    const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: sentido * el.clientWidth * 0.85, behavior: reducir ? 'auto' : 'smooth' });
  }

  const sinDesplazamiento = bordes.inicio && bordes.fin;

  return (
    <div className={styles.carrusel} style={{ '--columna': columna, '--columna-movil': columnaMovil }}>
      <div className={styles.cabecera}>
        <div className={styles.titulo}>{cabecera}</div>
        {!sinDesplazamiento && (
          <div className={styles.controles}>
            <button type="button" className={styles.flecha} onClick={() => mover(-1)} disabled={bordes.inicio}
              aria-controls={listaId} aria-label={`${etiqueta}: anteriores`}>
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button type="button" className={styles.flecha} onClick={() => mover(1)} disabled={bordes.fin}
              aria-controls={listaId} aria-label={`${etiqueta}: siguientes`}>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <ol id={listaId} ref={pista} className={styles.pista} aria-label={etiqueta}>
        {children}
      </ol>
    </div>
  );
}
