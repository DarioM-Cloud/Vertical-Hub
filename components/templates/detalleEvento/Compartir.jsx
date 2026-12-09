'use client';

import { useState } from 'react';
import { Share2 } from 'lucide-react';
import styles from './detalleEvento.module.scss';

/** Native share sheet on phones; elsewhere, copies the link and says so. */
export default function Compartir({ titulo }) {
  const [estado, setEstado] = useState('');

  async function compartir() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: titulo, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setEstado('Enlace copiado');
    } catch (error) {
      // Closing the share sheet is not an error worth showing.
      if (error?.name !== 'AbortError') setEstado('No se pudo copiar el enlace');
    }
  }

  return (
    <>
      <button type="button" className={styles.botonSecundario} onClick={compartir}>
        <Share2 size={17} aria-hidden="true" /> Compartir
      </button>
      <span className={styles.estado} role="status">{estado}</span>
    </>
  );
}
