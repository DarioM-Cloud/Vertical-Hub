'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { guardarPerfil } from '@/lib/actions/escalador';
import { textoError } from './textos';
import styles from './escalador.module.scss';

/** Edits the own profile in a native <dialog>. Everything here is what other climbers see. */
export default function FormPerfil({ abierto, alCerrar, perfil }) {
  const dialogo = useRef(null);
  const tituloId = useId();
  const [pendiente, empezar] = useTransition();
  const [error, setError] = useState(null);
  const [datos, setDatos] = useState(null);

  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    if (abierto && !el.open) {
      setDatos({
        nombre: perfil.nombre ?? '',
        bio: perfil.bio ?? '',
        ubicacion: perfil.ubicacion ?? '',
        rocodromoHabitual: perfil.rocodromoHabitual ?? '',
        modalidadFavorita: perfil.modalidadFavorita ?? '',
        esPrivado: perfil.esPrivado ? 'privado' : 'publico',
      });
      setError(null);
      el.showModal();
    } else if (!abierto && el.open) {
      el.close();
    }
  }, [abierto, perfil]);

  const cambiar = (e) => setDatos((d) => ({ ...d, [e.target.name]: e.target.value }));

  const enviar = (e) => {
    e.preventDefault();
    setError(null);
    empezar(async () => {
      const r = await guardarPerfil({
        nombre: datos.nombre.trim(),
        bio: datos.bio.trim() || null,
        ubicacion: datos.ubicacion.trim() || null,
        rocodromoHabitual: datos.rocodromoHabitual.trim() || null,
        modalidadFavorita: datos.modalidadFavorita || null,
        esPrivado: datos.esPrivado === 'privado',
      });
      if (!r.ok) {
        setError(textoError(r.error));
        return;
      }
      alCerrar();
    });
  };

  return (
    <dialog ref={dialogo} className={styles.dialogo} aria-labelledby={tituloId} onClose={alCerrar}>
      {datos && (
        <form className={styles.dialogoCuerpo} onSubmit={enviar}>
          <h2 id={tituloId} className={styles.dialogoTitulo}>Editar perfil</h2>
          <p className={styles.nota}>Esto es lo que ven los demás escaladores. Tu correo no se muestra nunca.</p>

          <div className={styles.campos}>
            <label className={styles.campoAncho}>
              Nombre
              <input name="nombre" value={datos.nombre} onChange={cambiar} required maxLength={60} autoComplete="nickname" />
            </label>
            <label className={styles.campoAncho}>
              Sobre ti <span className={styles.ayuda}>(hasta 280 caracteres)</span>
              <textarea name="bio" value={datos.bio} onChange={cambiar} rows={3} maxLength={280} />
            </label>
            <label className={styles.campo}>
              Ubicación
              <input name="ubicacion" value={datos.ubicacion} onChange={cambiar} maxLength={80} placeholder="Ej.: Burgos" />
            </label>
            <label className={styles.campo}>
              Rocódromo habitual
              <input name="rocodromoHabitual" value={datos.rocodromoHabitual} onChange={cambiar} maxLength={80} />
            </label>
            <label className={styles.campoAncho}>
              Modalidad favorita
              <select name="modalidadFavorita" value={datos.modalidadFavorita} onChange={cambiar}>
                <option value="">Sin indicar</option>
                <option value="boulder">Bloque</option>
                <option value="deportiva">Cuerda</option>
                <option value="ambas">Bloque y cuerda</option>
              </select>
            </label>

            <fieldset className={styles.opciones}>
              <legend>Quién ve tu nivel y tu cuadernillo</legend>
              <label>
                <input type="radio" name="esPrivado" value="publico" checked={datos.esPrivado === 'publico'} onChange={cambiar} />
                <span><strong>Público</strong> <span className={styles.ayuda}>Cualquier escalador con cuenta, y te pueden seguir sin pedírtelo.</span></span>
              </label>
              <label>
                <input type="radio" name="esPrivado" value="privado" checked={datos.esPrivado === 'privado'} onChange={cambiar} />
                <span><strong>Privado</strong> <span className={styles.ayuda}>Solo quien aceptes. Los demás solo ven tu nombre.</span></span>
              </label>
            </fieldset>
          </div>

          {error && <p className={styles.error} role="alert">{error}</p>}

          <div className={styles.pie}>
            <button type="button" className={styles.botonSecundario} onClick={alCerrar}>Cancelar</button>
            <button type="submit" className={styles.boton} disabled={pendiente}>
              {pendiente ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
