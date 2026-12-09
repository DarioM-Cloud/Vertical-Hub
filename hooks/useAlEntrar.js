'use client';

import { useEffect, useRef, useState } from 'react';

/** True when the visitor asked the system for less motion. */
export function sinMovimiento() {
  return typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Watches an element and reports the first time it scrolls into view.
 * Elements already on screen when the page loads are left as they are; elements further down get
 * `data-entrada="oculto"` and then `"visible"`, which the CSS turns into a short fade and lift.
 * The server HTML never hides anything, so without JavaScript or with reduced motion every card
 * shows at once.
 */
export function useAlEntrar(umbral = 0.2) {
  const ref = useRef(null);
  const [visto, setVisto] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined' || sinMovimiento()) return undefined;
    let primera = true;
    const observador = new IntersectionObserver(([entrada]) => {
      if (entrada.isIntersecting) {
        if (!primera) el.dataset.entrada = 'visible';
        setVisto(true);
        observador.disconnect();
      } else if (primera) {
        el.dataset.entrada = 'oculto';
      }
      primera = false;
    }, { threshold: umbral });
    observador.observe(el);
    return () => observador.disconnect();
  }, [umbral]);

  return [ref, visto];
}

/**
 * Counts from 0 up to `objetivo` once `arrancar` is true. Until then, and with reduced motion,
 * it returns the real number, so the server HTML and screen readers always get the right value.
 */
export function useContador(objetivo, arrancar, duracion = 900) {
  const [valor, setValor] = useState(objetivo);

  useEffect(() => {
    if (!arrancar || sinMovimiento() || !Number.isFinite(objetivo) || objetivo <= 0) return undefined;
    let marco;
    const inicio = performance.now();
    const paso = (t) => {
      const avance = Math.min(1, (t - inicio) / duracion);
      const suave = 1 - (1 - avance) ** 3; // ease-out cubic: fast start, gentle stop
      setValor(Math.round(objetivo * suave));
      if (avance < 1) marco = requestAnimationFrame(paso);
    };
    marco = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(marco);
  }, [objetivo, arrancar, duracion]);

  return arrancar ? valor : objetivo;
}
