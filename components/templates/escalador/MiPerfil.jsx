'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, Pencil, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import Migas, { INICIO } from '@/components/_base/ui/migas';
import { LIMITE_CUADERNILLO } from '@/lib/nivel';
import Cabecera from './Cabecera';
import Cuadernillo from './Cuadernillo';
import Evolucion from './Evolucion';
import MiCalendario from './MiCalendario';
import TuCuenta from './TuCuenta';
import FormPerfil from './FormPerfil';
import ListaEscaladores from './ListaEscaladores';
import Nivel from './Nivel';
import styles from './escalador.module.scss';

/** The own profile: everything editable, and shown as others see it. */
export default function MiPerfil({ uid, perfil, ascensiones, evolucion, seguidores, siguiendo, solicitudes, calendario }) {
  const [editando, setEditando] = useState(false);
  const { logout } = useAuth();
  const router = useRouter();

  const salir = async () => {
    await logout();
    router.push('/');
  };

  return (
    <main className={styles.pagina}>
      <Migas items={[INICIO, { texto: 'Mi perfil' }]} />
      <Cabecera perfil={perfil} seguidores={seguidores} siguiendo={siguiendo} enlaces>
        <button type="button" className={styles.boton} onClick={() => setEditando(true)}>
          <Pencil size={16} aria-hidden="true" /> Editar perfil
        </button>
        <Link href="/escaladores" className={styles.botonSecundario}>
          <Users size={16} aria-hidden="true" /> Buscar escaladores
        </Link>
        <button type="button" className={styles.botonPeligro} onClick={salir}>
          <LogOut size={16} aria-hidden="true" /> Cerrar sesión
        </button>
      </Cabecera>

      {solicitudes.length > 0 && (
        <section className={styles.tarjeta} aria-labelledby="solicitudes-titulo">
          <h2 id="solicitudes-titulo" className={styles.seccionTitulo}>
            Solicitudes para seguirte ({solicitudes.length})
          </h2>
          <p className={styles.nota}>Si aceptas, verán tu nivel, tu progreso y tu cuadernillo.</p>
          <ListaEscaladores escaladores={solicitudes} modo="solicitud" lectorUid={uid} vacio="" />
        </section>
      )}

      <Nivel nivel={perfil.nivel} propio />
      <Evolucion meses={evolucion} />
      <Cuadernillo ascensiones={ascensiones} editable limite={LIMITE_CUADERNILLO} />
      {calendario && <MiCalendario {...calendario} />}
      <TuCuenta />

      <FormPerfil abierto={editando} alCerrar={() => setEditando(false)} perfil={perfil} />
    </main>
  );
}
