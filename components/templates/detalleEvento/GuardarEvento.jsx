'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { BookmarkCheck, BookmarkPlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { estadoEventoGuardado, guardarEvento, quitarEvento } from '@/lib/actions/calendario';
import { textoError } from '@/components/templates/escalador/textos';
import styles from './detalleEvento.module.scss';

/**
 * Saves the event in the climber's own calendar (/perfil). The page is cached for everyone, so
 * whether this climber saved it is asked once the page is in the browser.
 */
export default function GuardarEvento({ gymId, eventoId }) {
  const { user, loading } = useAuth();
  const [guardado, setGuardado] = useState(null); // null while unknown
  const [error, setError] = useState(null);
  const [pendiente, empezar] = useTransition();

  useEffect(() => {
    if (!user) return undefined;
    let vivo = true;
    estadoEventoGuardado(gymId, eventoId).then((r) => {
      if (vivo && r.ok) setGuardado(r.guardado);
    });
    return () => { vivo = false; };
  }, [user, gymId, eventoId]);

  if (loading) return null;
  if (!user) {
    return (
      <p className={styles.estado}>
        <Link href={`/login?next=/rocodromos/${gymId}/eventos/${eventoId}`}>Inicia sesión</Link> para guardarlo en tu calendario.
      </p>
    );
  }

  const cambiar = () => {
    setError(null);
    empezar(async () => {
      const r = guardado ? await quitarEvento(gymId, eventoId) : await guardarEvento(gymId, eventoId);
      if (!r.ok) {
        setError(textoError(r.error));
        return;
      }
      setGuardado(!guardado);
    });
  };

  return (
    <>
      <button type="button" className={styles.botonSecundario} onClick={cambiar}
        disabled={pendiente || guardado === null} aria-pressed={Boolean(guardado)}>
        {guardado
          ? <><BookmarkCheck size={17} aria-hidden="true" /> Guardado en tu calendario</>
          : <><BookmarkPlus size={17} aria-hidden="true" /> Guardar en mi calendario</>}
      </button>
      <span className={`${styles.estado} ${error ? styles.estadoError : ''}`} role="status">
        {error ?? (guardado ? <Link href="/perfil#mi-calendario">Ver mi calendario</Link> : '')}
      </span>
    </>
  );
}
