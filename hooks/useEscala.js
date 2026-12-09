'use client';

import { useCallback, useSyncExternalStore } from 'react';

// The climber's grade scale for boulders ('francesa' or 'v'), kept in this browser only:
// no account or cookie needed. Every component using it updates at once when it changes.

const CLAVE = 'vh-escala';
const EVENTO = 'vh-escala-cambio';

function leer() {
  try {
    return window.localStorage.getItem(CLAVE) === 'v' ? 'v' : 'francesa';
  } catch {
    return 'francesa';
  }
}

function suscribir(avisar) {
  window.addEventListener('storage', avisar);
  window.addEventListener(EVENTO, avisar);
  return () => {
    window.removeEventListener('storage', avisar);
    window.removeEventListener(EVENTO, avisar);
  };
}

/** [escala, cambiarEscala]. The server always renders 'francesa'; the browser then applies the choice. */
export function useEscala() {
  const escala = useSyncExternalStore(suscribir, leer, () => 'francesa');
  const cambiar = useCallback((nueva) => {
    try {
      window.localStorage.setItem(CLAVE, nueva === 'v' ? 'v' : 'francesa');
    } catch {
      // Private mode or storage full: the choice simply is not remembered.
    }
    window.dispatchEvent(new Event(EVENTO));
  }, []);
  return [escala, cambiar];
}
