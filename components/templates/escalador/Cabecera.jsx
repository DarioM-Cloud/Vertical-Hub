import Link from 'next/link';
import { Building2, Globe, Lock, MapPin, Mountain } from 'lucide-react';
import { MODALIDAD_TEXTO, iniciales } from './textos';
import styles from './escalador.module.scss';

/** Name, details and counts of a climber. `enlaces`: link the counts to the own connections page. */
export default function Cabecera({ perfil, seguidores, siguiendo, enlaces = false, children }) {
  const cifra = (n, texto, tab) => (
    <li>
      <strong>{n ?? '–'}</strong>
      {enlaces ? <Link href={`/escaladores?ver=${tab}`}>{texto}</Link> : <span>{texto}</span>}
    </li>
  );
  return (
    <section className={styles.tarjeta}>
      <div className={styles.cabecera}>
        <div className={styles.avatar} aria-hidden="true">{iniciales(perfil.nombre)}</div>
        <div className={styles.identidad}>
          <h1 className={styles.nombre}>{perfil.nombre}</h1>
          {perfil.bio && <p className={styles.bio}>{perfil.bio}</p>}
          <ul className={styles.etiquetas} aria-label="Datos del perfil">
            <li className={styles.etiqueta}>
              {perfil.esPrivado ? <Lock size={14} aria-hidden="true" /> : <Globe size={14} aria-hidden="true" />}
              {perfil.esPrivado ? 'Perfil privado' : 'Perfil público'}
            </li>
            {perfil.ubicacion && (
              <li className={styles.etiqueta}><MapPin size={14} aria-hidden="true" />{perfil.ubicacion}</li>
            )}
            {perfil.rocodromoHabitual && (
              <li className={styles.etiqueta}><Building2 size={14} aria-hidden="true" />{perfil.rocodromoHabitual}</li>
            )}
            {perfil.modalidadFavorita && (
              <li className={styles.etiqueta}><Mountain size={14} aria-hidden="true" />{MODALIDAD_TEXTO[perfil.modalidadFavorita]}</li>
            )}
          </ul>
          <ul className={styles.cifras}>
            <li><strong>{perfil.totalAscensiones ?? '–'}</strong><span>ascensiones</span></li>
            {cifra(seguidores, 'seguidores', 'seguidores')}
            {cifra(siguiendo, 'siguiendo', 'siguiendo')}
          </ul>
        </div>
        {children && <div className={styles.acciones}>{children}</div>}
      </div>
    </section>
  );
}
