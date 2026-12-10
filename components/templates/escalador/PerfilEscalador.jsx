import { Lock } from 'lucide-react';
import Migas, { ESCALADORES, INICIO } from '@/components/_base/ui/migas';
import BotonSeguir from './BotonSeguir';
import Cabecera from './Cabecera';
import Cuadernillo from './Cuadernillo';
import Evolucion from './Evolucion';
import Nivel from './Nivel';
import { LIMITE_CUADERNILLO } from '@/lib/nivel';
import styles from './escalador.module.scss';

/** Another climber's page: details, follow button, and their activity when the reader may see it. */
export default function PerfilEscalador({ lectorUid, perfil, relacion, puedeVer, seguidores, siguiendo, ascensiones, evolucion }) {
  return (
    <main className={styles.pagina}>
      <Migas items={[INICIO, ESCALADORES, { texto: perfil.nombre }]} />
      <Cabecera perfil={perfil} seguidores={seguidores} siguiendo={siguiendo}>
        <BotonSeguir lectorUid={lectorUid} perfil={perfil} relacion={relacion} />
      </Cabecera>

      {puedeVer ? (
        <>
          <Nivel nivel={perfil.nivel} />
          <Evolucion meses={evolucion} />
          <Cuadernillo ascensiones={ascensiones} limite={LIMITE_CUADERNILLO} />
        </>
      ) : (
        <section className={styles.tarjeta}>
          <div className={styles.bloqueado}>
            <Lock size={28} aria-hidden="true" />
            <p style={{ margin: 0 }}>
              <strong>Este perfil es privado.</strong>{' '}
              {relacion?.estado === 'pendiente'
                ? 'Tu solicitud está enviada: verás su nivel y su cuadernillo cuando la acepte.'
                : 'Pide seguirle para ver su nivel, su progreso y su cuadernillo.'}
            </p>
          </div>
        </section>
      )}
    </main>
  );
}
