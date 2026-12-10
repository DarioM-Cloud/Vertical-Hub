import Link from 'next/link';
import Migas, { INICIO } from '@/components/_base/ui/migas';
import styles from './creditos.module.scss';

function Enlace({ href, children }) {
  return href ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : children;
}

/** Who took each photo and under which licence. Server component. */
export default function Creditos({ creditos }) {
  return (
    <div className={styles.pagina}>
      <Migas items={[INICIO, { texto: 'Créditos de las fotos' }]} />
      <h1 className={styles.titulo}>Créditos de las fotos</h1>
      <p className={styles.intro}>
        Las fotos de los rocódromos son <strong>ilustrativas</strong>: imágenes con licencia libre de{' '}
        <a href="https://commons.wikimedia.org" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>{' '}
        que no muestran el rocódromo de la ficha. Vertical Hub no tiene fotos propias de los rocódromos reales.
        Gracias a sus autores por compartirlas.
      </p>

      {creditos.length === 0 ? (
        <p className={styles.vacio}>Todavía no hay fotos publicadas.</p>
      ) : (
        <ul className={styles.lista}>
          {creditos.map(({ gymId, nombre, ciudad, tipo, foto }) => (
            <li key={gymId} className={styles.fila}>
              {/* eslint-disable-next-line @next/next/no-img-element -- images are unoptimised by design (next.config.mjs) */}
              <img className={styles.miniatura} src={foto.url} alt="" loading="lazy" />
              <div className={styles.texto}>
                <p className={styles.gym}>
                  <Link href={`/rocodromos/${gymId}`}>{nombre}</Link>
                  <span className={styles.ciudad}> · {ciudad}</span>
                  {tipo === 'demo' && <span className={styles.ejemplo}>Ejemplo</span>}
                </p>
                <p className={styles.credito}>
                  Foto de <Enlace href={foto.fuenteUrl}>{foto.autor}</Enlace>
                  {' · '}<Enlace href={foto.licenciaUrl}>{foto.licencia}</Enlace>
                  {foto.ilustrativa && <> · ilustrativa, no es este rocódromo</>}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
