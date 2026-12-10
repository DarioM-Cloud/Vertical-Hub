'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, LogIn, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { borrarCuenta } from '@/lib/actions/cuenta';
import { CONFIRMACION_BORRADO } from '@/lib/cuenta';
import { textoError } from './textos';
import styles from './escalador.module.scss';

const VOLVER_A_ENTRAR = `/login?next=${encodeURIComponent('/perfil#tu-cuenta')}`;

/** "Tu cuenta" on /perfil: download everything (GDPR art. 15 and 20) or delete the account (art. 17). */
export default function TuCuenta() {
  const { user, logout } = useAuth();
  const [abierto, setAbierto] = useState(false);
  const esPersonal = user?.isSuperAdmin || user?.isRocoAdmin;

  return (
    <section id="tu-cuenta" className={styles.tarjeta} aria-labelledby="tu-cuenta-titulo">
      <h2 id="tu-cuenta-titulo" className={styles.seccionTitulo}>Tu cuenta</h2>
      <p className={styles.nota}>
        Descarga en un archivo todo lo que guardamos de ti: cuenta, perfil, cuadernillo, seguimientos y calendario.
      </p>
      <div className={styles.acciones}>
        <a href="/perfil/exportar" download className={styles.botonSecundario}>
          <Download size={16} aria-hidden="true" /> Descargar mis datos
        </a>
        {!esPersonal && (
          <button type="button" className={styles.botonPeligro} onClick={() => setAbierto(true)}>
            <Trash2 size={16} aria-hidden="true" /> Borrar mi cuenta
          </button>
        )}
      </div>
      {esPersonal && (
        <p className={styles.nota}>
          Tu cuenta gestiona un rocódromo o la web. Para borrarla, pide antes que te quiten ese rol.
        </p>
      )}
      <BorrarCuenta abierto={abierto} alCerrar={() => setAbierto(false)} logout={logout} />
    </section>
  );
}

function BorrarCuenta({ abierto, alCerrar, logout }) {
  const router = useRouter();
  const dialogo = useRef(null);
  const tituloId = useId();
  const campoId = useId();
  const [texto, setTexto] = useState('');
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    else if (!abierto && el.open) el.close();
  }, [abierto]);

  const cerrar = () => {
    if (borrando) return;
    setTexto('');
    setError(null);
    alCerrar();
  };

  const confirmar = async (evento) => {
    evento.preventDefault();
    setBorrando(true);
    setError(null);
    let resultado;
    try {
      resultado = await borrarCuenta(texto.trim());
    } catch {
      resultado = { ok: false, error: 'server' };
    }
    if (!resultado.ok) {
      setError(resultado.error);
      setBorrando(false);
      return;
    }
    // The server already removed the cookie and the account; this clears the browser's sign-in.
    try {
      await logout();
    } finally {
      window.location.assign('/cuenta-borrada');
    }
  };

  const volverAEntrar = async () => {
    await logout();
    router.push(VOLVER_A_ENTRAR);
  };

  const listo = texto.trim() === CONFIRMACION_BORRADO;

  return (
    <dialog ref={dialogo} className={styles.dialogo} aria-labelledby={tituloId} onClose={cerrar}
      onCancel={(e) => { if (borrando) e.preventDefault(); }}>
      <form className={styles.dialogoCuerpo} onSubmit={confirmar}>
        <h2 id={tituloId} className={styles.dialogoTitulo}>¿Borrar tu cuenta?</h2>
        <p className={styles.nota}>
          Se borran tu cuenta, tu perfil, tu cuadernillo, tu calendario con su enlace privado y tus
          seguimientos en los dos sentidos. <strong>No se puede deshacer.</strong> Si quieres conservar tu
          cuadernillo, descarga antes tus datos.
        </p>
        <label className={styles.campo} htmlFor={campoId}>
          Escribe {CONFIRMACION_BORRADO} para confirmar
          <input id={campoId} value={texto} onChange={(e) => setTexto(e.target.value)}
            autoComplete="off" autoCapitalize="characters" spellCheck={false} disabled={borrando} />
          <span className={styles.ayuda}>Por seguridad, solo se puede en los 5 minutos siguientes a iniciar sesión.</span>
        </label>

        {error && (
          <div className={styles.error} role="alert">
            {textoError(error)}
            {error === 'recent_sign_in_required' && (
              <p className={styles.errorAccion}>
                <button type="button" className={styles.botonSecundario} onClick={volverAEntrar}>
                  <LogIn size={16} aria-hidden="true" /> Volver a iniciar sesión
                </button>
              </p>
            )}
          </div>
        )}

        <div className={styles.pie}>
          <button type="button" className={styles.botonSecundario} onClick={cerrar} disabled={borrando}>
            Cancelar
          </button>
          <button type="submit" className={styles.botonPeligro} disabled={!listo || borrando}>
            <Trash2 size={16} aria-hidden="true" /> {borrando ? 'Borrando…' : 'Borrar mi cuenta'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
