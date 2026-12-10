'use client';

import { useState, useTransition } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import Grado from '@/components/_base/ui/grado';
import { borrarAscension } from '@/lib/actions/escalador';
import FormAscension from './FormAscension';
import { ESTILO_TEXTO, MODALIDAD_TEXTO, fechaCorta, textoError } from './textos';
import styles from './escalador.module.scss';

const FILTROS = [
  { id: 'todas', texto: 'Todas' },
  { id: 'boulder', texto: 'Bloque' },
  { id: 'deportiva', texto: 'Cuerda' },
];

/**
 * The logbook: newest first, filterable by modality. With `editable` (the own profile) each entry
 * can be edited or deleted, and new climbs logged from here.
 */
export default function Cuadernillo({ ascensiones, editable = false, limite }) {
  const [filtro, setFiltro] = useState('todas');
  const [formulario, setFormulario] = useState(null); // null | { ascension }
  const [error, setError] = useState(null);
  const [borrando, empezar] = useTransition();

  const visibles = ascensiones.filter((a) => filtro === 'todas' || a.modalidad === filtro);

  const borrar = (a) => {
    if (!window.confirm(`¿Borrar «${a.viaNombre}» del cuadernillo? Tu nivel se recalculará.`)) return;
    setError(null);
    empezar(async () => {
      const r = await borrarAscension(a.id);
      if (!r.ok) setError(textoError(r.error));
    });
  };

  return (
    <section className={styles.tarjeta} aria-labelledby="cuadernillo-titulo">
      <div className={styles.cuadernilloCabecera}>
        <div>
          <h2 id="cuadernillo-titulo" className={styles.seccionTitulo}>Cuadernillo de ascensiones</h2>
          <p className={styles.nota} style={{ margin: 0 }}>
            {ascensiones.length} {ascensiones.length === 1 ? 'ascensión' : 'ascensiones'}
            {limite && ascensiones.length >= limite ? ` (las ${limite} más recientes)` : ''}
          </p>
        </div>
        <div className={styles.acciones}>
          <div className={styles.chips} role="group" aria-label="Filtrar por modalidad">
            {FILTROS.map((f) => (
              <button key={f.id} type="button" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
                {f.texto}
              </button>
            ))}
          </div>
          {editable && (
            <button type="button" className={styles.boton} onClick={() => setFormulario({ ascension: null })}>
              <Plus size={16} aria-hidden="true" /> Apuntar vía
            </button>
          )}
        </div>
      </div>

      {error && <p className={styles.error} role="alert">{error}</p>}

      {visibles.length === 0 ? (
        <p className={styles.vacio}>
          {ascensiones.length === 0
            ? (editable ? 'Aún no has apuntado ninguna vía. Apunta la primera aquí o desde la ficha de un rocódromo.'
              : 'Aún no ha apuntado ninguna vía.')
            : 'No hay ascensiones de esta modalidad.'}
        </p>
      ) : (
        <ul className={styles.lista} aria-busy={borrando}>
          {visibles.map((a) => (
            <li key={a.id} className={styles.ascension}>
              <span className={styles.ascensionGrado}>
                {a.modalidad ? <Grado grado={a.grado} modalidad={a.modalidad} /> : a.grado}
              </span>
              <div>
                <p className={styles.ascensionNombre}>{a.viaNombre}</p>
                <p className={styles.ascensionDatos}>
                  {a.estilo && <span className={`${styles.estilo} ${styles[`estilo_${a.estilo}`] ?? ''}`}>{ESTILO_TEXTO[a.estilo]}</span>}
                  {' '}{MODALIDAD_TEXTO[a.modalidad] ?? ''}
                  {a.rocodromoNombre ? ` · ${a.rocodromoNombre}` : ''}
                  {a.intentos > 1 ? ` · ${a.intentos} intentos` : ''}
                  {' · '}{fechaCorta(a.dia)}
                </p>
              </div>
              {editable && (
                <div className={styles.acciones}>
                  <button type="button" className={styles.botonEnlace} onClick={() => setFormulario({ ascension: a })}
                    aria-label={`Editar ${a.viaNombre}`}>
                    <Pencil size={16} aria-hidden="true" />
                  </button>
                  <button type="button" className={styles.botonEnlace} onClick={() => borrar(a)} disabled={borrando}
                    aria-label={`Borrar ${a.viaNombre}`}>
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {editable && (
        <FormAscension abierto={formulario !== null} ascension={formulario?.ascension ?? null}
          alCerrar={() => setFormulario(null)} />
      )}
    </section>
  );
}
