'use client';

import { useState, useTransition } from 'react';
import { Copy, KeyRound, Lock, RefreshCw, X } from 'lucide-react';
import CalendarioMes from '@/components/_base/ui/calendarioMes';
import Suscribir from '@/components/_base/ui/calendarioMes/Suscribir';
import { crearEnlaceCalendario, desactivarEnlaceCalendario, quitarEvento } from '@/lib/actions/calendario';
import { fechaCorta, textoError } from './textos';
import styles from './escalador.module.scss';

/**
 * The climber's own calendar: the events they saved, as a month grid, and the secret link that
 * lets a calendar app subscribe to it. Only shown on /perfil: nobody else sees it.
 */
export default function MiCalendario({ eventos, perdidos, hoy, enlace }) {
  const [error, setError] = useState(null);
  const [quitando, empezar] = useTransition();

  const quitar = (e) => {
    setError(null);
    empezar(async () => {
      const r = await quitarEvento(e.gymId, e.id);
      if (!r.ok) setError(textoError(r.error));
    });
  };

  return (
    <section id="mi-calendario" className={styles.tarjeta} aria-labelledby="calendario-titulo">
      <h2 id="calendario-titulo" className={styles.seccionTitulo}>Mi calendario</h2>
      <p className={styles.nota}>
        <Lock size={13} aria-hidden="true" /> Solo lo ves tú. Guarda eventos desde la página de cada evento.
      </p>
      {perdidos > 0 && (
        <p className={styles.nota}>
          {perdidos === 1 ? 'Un evento que guardaste ya no está publicado' : `${perdidos} eventos que guardaste ya no están publicados`}
          {' '}y no aparece en el calendario.
        </p>
      )}
      {error && <p className={styles.error} role="alert">{error}</p>}

      <CalendarioMes eventos={eventos} hoy={hoy} conGym
        vacio={eventos.length === 0 ? 'Aún no has guardado ningún evento.' : 'No tienes eventos este mes.'}
        accion={(e) => (
          <button type="button" className={styles.botonEnlace} onClick={() => quitar(e)} disabled={quitando}
            aria-label={`Quitar «${e.titulo}» de mi calendario`}>
            <X size={16} aria-hidden="true" />
          </button>
        )} />

      <EnlaceCalendario enlace={enlace} />
    </section>
  );
}

/**
 * The private feed link. The token is shown only right after it is made: the server keeps just
 * its hash, so a lost link is replaced, never shown again.
 */
function EnlaceCalendario({ enlace }) {
  const [token, setToken] = useState(null);
  const [confirmando, setConfirmando] = useState(false);
  const [copiado, setCopiado] = useState('');
  const [error, setError] = useState(null);
  const [pendiente, empezar] = useTransition();

  const ruta = token ? `/feeds/mi-calendario/${token}/eventos.ics` : null;

  const crear = () => {
    setError(null);
    setCopiado('');
    empezar(async () => {
      const r = await crearEnlaceCalendario();
      if (!r.ok) return setError(textoError(r.error));
      setToken(r.token);
      return undefined;
    });
  };

  const desactivar = () => {
    setError(null);
    empezar(async () => {
      const r = await desactivarEnlaceCalendario();
      if (!r.ok) return setError(textoError(r.error));
      setToken(null);
      setConfirmando(false);
      return undefined;
    });
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${ruta}`);
      setCopiado('Enlace copiado');
    } catch {
      setCopiado('No se pudo copiar: selecciónalo y cópialo a mano');
    }
  };

  return (
    <div className={styles.enlaceCalendario}>
      <h3 className={styles.subtitulo}><KeyRound size={16} aria-hidden="true" /> Verlo en tu calendario del móvil</h3>
      <p className={styles.nota}>
        Un enlace privado para Google Calendar, Outlook o el calendario del móvil: los eventos que guardes aparecerán solos.
        Quien tenga el enlace ve tus eventos guardados, así que no lo compartas.
      </p>

      {token ? (
        <div className={styles.enlaceNuevo}>
          <p className={styles.aviso}>Cópialo ahora: por seguridad no lo volveremos a mostrar. Si lo pierdes, crea otro.</p>
          <div className={styles.enlaceFila}>
            <input readOnly value={`${window.location.origin}${ruta}`}
              aria-label="Enlace privado de tu calendario" onFocus={(e) => e.target.select()} />
            <button type="button" className={styles.botonSecundario} onClick={copiar}>
              <Copy size={16} aria-hidden="true" /> Copiar
            </button>
          </div>
          <span className={styles.nota} role="status">{copiado}</span>
          <Suscribir ruta={ruta} texto="Añadir a mi calendario" />
        </div>
      ) : enlace ? (
        <p className={styles.nota}>Tienes un enlace activo desde el {fechaCorta(enlace.creadoEn?.slice(0, 10))}.</p>
      ) : null}

      {error && <p className={styles.error} role="alert">{error}</p>}

      <div className={styles.acciones}>
        {!token && (
          <button type="button" className={styles.boton} onClick={crear} disabled={pendiente}>
            {enlace ? <><RefreshCw size={16} aria-hidden="true" /> Crear un enlace nuevo</> : 'Crear enlace privado'}
          </button>
        )}
        {(enlace || token) && !confirmando && (
          <button type="button" className={styles.botonSecundario} onClick={() => setConfirmando(true)} disabled={pendiente}>
            Desactivar enlace
          </button>
        )}
        {confirmando && (
          <>
            <span className={styles.nota}>Tus calendarios dejarán de recibir eventos.</span>
            <button type="button" className={styles.botonPeligro} onClick={desactivar} disabled={pendiente}>
              Sí, desactivar
            </button>
            <button type="button" className={styles.botonSecundario} onClick={() => setConfirmando(false)} disabled={pendiente}>
              Cancelar
            </button>
          </>
        )}
      </div>
      {enlace && !token && (
        <p className={styles.nota}>Crear uno nuevo desactiva el anterior.</p>
      )}
    </div>
  );
}
