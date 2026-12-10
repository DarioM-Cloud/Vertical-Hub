'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import Grado from '@/components/_base/ui/grado';
import { quitarSeguidor, responderSolicitud } from '@/lib/actions/escalador';
import BotonSeguir from './BotonSeguir';
import { iniciales, textoError } from './textos';
import styles from './escalador.module.scss';

function ResumenNivel({ escalador }) {
  const { boulder, deportiva } = escalador.nivel ?? {};
  if (!boulder && !deportiva) {
    return <p className={styles.escaladorNivel}>{escalador.esPrivado ? 'Perfil privado' : 'Sin nivel todavía'}</p>;
  }
  return (
    <p className={styles.escaladorNivel}>
      {boulder && <>Bloque <Grado grado={boulder.grado} modalidad="boulder" /></>}
      {boulder && deportiva && ' · '}
      {deportiva && <>Cuerda {deportiva.grado}</>}
    </p>
  );
}

function Acciones({ modo, escalador, lectorUid }) {
  const [pendiente, empezar] = useTransition();
  const [error, setError] = useState(null);
  const ejecutar = (accion) => {
    setError(null);
    empezar(async () => {
      const r = await accion();
      if (!r.ok) setError(textoError(r.error));
    });
  };

  if (modo === 'solicitud') {
    return (
      <div className={styles.acciones}>
        <button type="button" className={styles.boton} disabled={pendiente}
          onClick={() => ejecutar(() => responderSolicitud(escalador.id, true))}
          aria-label={`Aceptar a ${escalador.nombre}`}>Aceptar</button>
        <button type="button" className={styles.botonSecundario} disabled={pendiente}
          onClick={() => ejecutar(() => responderSolicitud(escalador.id, false))}
          aria-label={`Rechazar a ${escalador.nombre}`}>Rechazar</button>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
    );
  }
  if (modo === 'seguidor') {
    return (
      <div className={styles.acciones}>
        {!escalador.teSigo && (
          <BotonSeguir lectorUid={lectorUid} perfil={escalador} relacion={null} />
        )}
        <button type="button" className={styles.botonEnlace} disabled={pendiente}
          onClick={() => {
            if (window.confirm(`¿Quitar a ${escalador.nombre} de tus seguidores?`)) {
              ejecutar(() => quitarSeguidor(escalador.id));
            }
          }}>Quitar</button>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
    );
  }
  return <BotonSeguir lectorUid={lectorUid} perfil={escalador} relacion={escalador.estado ? { estado: escalador.estado } : null} />;
}

/**
 * Climbers as rows: initials, name (link to their page), level when the reader may see it, and
 * the action of the list: follow (search, following), accept or turn down (requests), remove (followers).
 */
export default function ListaEscaladores({ escaladores, modo = 'buscar', lectorUid, vacio }) {
  if (escaladores.length === 0) return <p className={styles.vacio}>{vacio}</p>;
  return (
    <ul className={styles.escaladores}>
      {escaladores.map((e) => (
        <li key={e.id} className={styles.escalador}>
          <span className={styles.avatarMini} aria-hidden="true">{iniciales(e.nombre)}</span>
          <div className={styles.escaladorTexto}>
            <Link href={`/escaladores/${e.id}`}>{e.nombre}</Link>
            <ResumenNivel escalador={e} />
          </div>
          <Acciones modo={modo} escalador={e} lectorUid={lectorUid} />
        </li>
      ))}
    </ul>
  );
}
