'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { apuntarAscension, editarAscension } from '@/lib/actions/escalador';
import { opcionesGrado } from '@/lib/grados';
import { useEscala } from '@/hooks/useEscala';
import { ESTILOS, MODALIDAD_TEXTO, hoy, textoError } from './textos';
import styles from './escalador.module.scss';

const VACIA = { viaNombre: '', grado: '6a', modalidad: 'deportiva', estilo: 'encadenada', intentos: '', dia: '' };

/**
 * Logs or edits a climb in a native <dialog>: it traps focus, closes with Escape and gives focus
 * back to the button that opened it, with no extra code.
 * `via`: a gym route ({ rocodromoId, rocodromoNombre, viaId, viaNombre, grado, modalidad }) whose
 * name, grade and modality are fixed. `ascension`: an entry of the logbook to edit.
 */
export default function FormAscension({ abierto, alCerrar, via = null, ascension = null, alGuardar }) {
  const dialogo = useRef(null);
  const tituloId = useId();
  const [escala] = useEscala();
  const [pendiente, empezar] = useTransition();
  const [error, setError] = useState(null);
  const fija = Boolean(via?.viaId || ascension?.viaId);
  const [datos, setDatos] = useState(VACIA);

  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    if (abierto && !el.open) {
      const base = ascension ?? via ?? {};
      setDatos({
        ...VACIA,
        ...base,
        intentos: base.intentos ? String(base.intentos) : '',
        dia: ascension?.dia ?? hoy(),
        estilo: ascension?.estilo ?? 'encadenada',
      });
      setError(null);
      el.showModal();
    } else if (!abierto && el.open) {
      el.close();
    }
  }, [abierto, via, ascension]);

  const cambiar = (e) => {
    const { name, value } = e.target;
    setDatos((d) => {
      const nuevo = { ...d, [name]: value };
      // A grade of one scale makes no sense in the other: reset it when the modality changes.
      if (name === 'modalidad') nuevo.grado = value === 'boulder' ? '6A' : '6a';
      return nuevo;
    });
  };

  const enviar = (e) => {
    e.preventDefault();
    setError(null);
    const entrada = {
      rocodromoId: (ascension ?? via)?.rocodromoId ?? null,
      viaId: (ascension ?? via)?.viaId ?? null,
      viaNombre: datos.viaNombre.trim(),
      grado: datos.grado,
      modalidad: datos.modalidad,
      estilo: datos.estilo,
      intentos: datos.intentos ? Number(datos.intentos) : null,
      dia: datos.dia,
    };
    empezar(async () => {
      const r = ascension ? await editarAscension(ascension.id, entrada) : await apuntarAscension(entrada);
      if (!r.ok) {
        setError(textoError(r.error));
        return;
      }
      alGuardar?.();
      alCerrar();
    });
  };

  const unIntento = datos.estilo === 'a_vista' || datos.estilo === 'flash';

  return (
    <dialog ref={dialogo} className={styles.dialogo} aria-labelledby={tituloId} onClose={alCerrar}>
      <form className={styles.dialogoCuerpo} onSubmit={enviar}>
        <h2 id={tituloId} className={styles.dialogoTitulo}>
          {ascension ? 'Editar ascensión' : 'Apuntar en el cuadernillo'}
        </h2>
        {via?.rocodromoNombre && <p className={styles.nota}>{via.rocodromoNombre}</p>}

        <div className={styles.campos}>
          <label className={styles.campoAncho}>
            Vía o bloque
            <input name="viaNombre" value={datos.viaNombre} onChange={cambiar} required maxLength={80}
              readOnly={fija} placeholder="Ej.: Desplome verde" />
          </label>

          <label className={styles.campo}>
            Modalidad
            <select name="modalidad" value={datos.modalidad} onChange={cambiar} disabled={fija}>
              <option value="deportiva">{MODALIDAD_TEXTO.deportiva}</option>
              <option value="boulder">{MODALIDAD_TEXTO.boulder}</option>
            </select>
          </label>

          <label className={styles.campo}>
            Grado
            <select name="grado" value={datos.grado} onChange={cambiar} disabled={fija}>
              {opcionesGrado(datos.modalidad, escala).map((o) => (
                <option key={o.valor} value={o.valor}>{o.etiqueta}</option>
              ))}
            </select>
          </label>

          <fieldset className={styles.opciones}>
            <legend>Cómo la hiciste</legend>
            {ESTILOS.map((e) => (
              <label key={e.id}>
                <input type="radio" name="estilo" value={e.id} checked={datos.estilo === e.id} onChange={cambiar} />
                <span><strong>{e.texto}</strong> <span className={styles.ayuda}>{e.ayuda}</span></span>
              </label>
            ))}
          </fieldset>

          <label className={styles.campo}>
            Fecha
            <input type="date" name="dia" value={datos.dia} onChange={cambiar} max={hoy()} required />
          </label>

          <label className={styles.campo}>
            Intentos <span className={styles.ayuda}>(opcional)</span>
            <input type="number" name="intentos" min={1} max={999} inputMode="numeric"
              value={unIntento ? '1' : datos.intentos} onChange={cambiar} disabled={unIntento} />
          </label>
        </div>

        {error && <p className={styles.error} role="alert">{error}</p>}

        <div className={styles.pie}>
          <button type="button" className={styles.botonSecundario} onClick={alCerrar}>Cancelar</button>
          <button type="submit" className={styles.boton} disabled={pendiente}>
            {pendiente ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
