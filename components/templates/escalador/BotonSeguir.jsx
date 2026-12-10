'use client';

import { useState, useTransition } from 'react';
import { dejarDeSeguir, seguir } from '@/lib/actions/escalador';
import { botonSeguir } from '@/lib/conexiones';
import { textoError } from './textos';
import styles from './escalador.module.scss';

/**
 * Follow, request, cancel or unfollow, from the reader's side. The page re-renders after the
 * action (revalidatePath), so the button reads its state from the server, not from a guess.
 */
export default function BotonSeguir({ lectorUid, perfil, relacion }) {
  const [pendiente, empezar] = useTransition();
  const [error, setError] = useState(null);
  const boton = botonSeguir(lectorUid, perfil, relacion);
  if (!boton) return null;

  const pulsar = () => {
    if (boton.accion === 'dejar') {
      const pregunta = relacion?.estado === 'pendiente'
        ? `¿Retirar la solicitud a ${perfil.nombre}?`
        : `¿Dejar de seguir a ${perfil.nombre}?${perfil.esPrivado ? ' Su perfil es privado: tendrás que volver a pedirlo.' : ''}`;
      if (!window.confirm(pregunta)) return;
    }
    setError(null);
    empezar(async () => {
      const r = boton.accion === 'seguir' ? await seguir(perfil.id) : await dejarDeSeguir(perfil.id);
      if (!r.ok) setError(textoError(r.error));
    });
  };

  return (
    <>
      <button type="button" onClick={pulsar} disabled={pendiente}
        className={boton.accion === 'seguir' ? styles.boton : styles.botonSecundario}
        aria-label={boton.accion === 'dejar' ? `${boton.texto}. Pulsa para cancelar` : `${boton.texto} a ${perfil.nombre}`}>
        {pendiente ? '…' : boton.texto}
      </button>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </>
  );
}
