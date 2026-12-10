'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { List, Map as MapIcon, MapPin, Search } from 'lucide-react';
import GymMap from '@/components/_base/ui/map';
import styles from './directorio.module.scss';

// Directory of every published gym: search, city, discipline, and a list or map view.
// Real gyms first; the two example gyms go last and say so.

const MODALIDADES = [
  { valor: 'boulder', etiqueta: 'Boulder' },
  { valor: 'deportiva', etiqueta: 'Deportiva' },
  { valor: 'autobelay', etiqueta: 'Autobelay' },
];
const NOMBRE_MODALIDAD = Object.fromEntries(MODALIDADES.map((m) => [m.valor, m.etiqueta]));

// Accents and case do not matter when searching ("leon" finds "León").
const normalizar = (texto) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function Tarjeta({ gym }) {
  const ejemplo = gym.tipo === 'demo';
  return (
    <li>
      <Link className={styles.tarjeta} href={`/rocodromos/${gym.id}`}>
        <div className={styles.imagen}>
          {gym.foto
            // eslint-disable-next-line @next/next/no-img-element -- images are unoptimised by design (next.config.mjs); cards get the 640 px copy
            ? <img className={styles.foto} src={gym.foto.url} alt="" loading="lazy" decoding="async" />
            : <div className={styles.patron} aria-hidden="true" />}
          {gym.foto?.ilustrativa && <span className={styles.ilustrativa}>Foto ilustrativa</span>}
        </div>
        <div className={styles.cuerpo}>
          <h3 className={styles.nombre}>{gym.nombre}</h3>
          <p className={styles.lugar}><MapPin size={14} aria-hidden="true" /> {gym.ciudad}</p>
          <p className={styles.modalidades}>{gym.modalidades.map((m) => NOMBRE_MODALIDAD[m] ?? m).join(' · ')}</p>
          <span className={ejemplo ? styles.marcaEjemplo : styles.marcaReal}>
            {ejemplo ? 'Ejemplo · con vías y aforo' : 'Datos comprobados'}
          </span>
        </div>
      </Link>
    </li>
  );
}

export default function Directorio({ gimnasios }) {
  const [texto, setTexto] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [modalidad, setModalidad] = useState('');
  const [vista, setVista] = useState('lista');

  const reales = gimnasios.filter((g) => g.tipo !== 'demo').length;
  const ciudades = useMemo(
    () => [...new Set(gimnasios.map((g) => g.ciudad))].sort((a, b) => a.localeCompare(b, 'es')),
    [gimnasios],
  );

  const visibles = useMemo(() => {
    const buscado = normalizar(texto.trim());
    return gimnasios
      .filter((g) => !buscado || normalizar(`${g.nombre} ${g.ciudad} ${g.provincia ?? ''}`).includes(buscado))
      .filter((g) => !ciudad || g.ciudad === ciudad)
      .filter((g) => !modalidad || g.modalidades.includes(modalidad))
      // Stable: the list already comes sorted by name, so this only moves the examples last.
      .sort((a, b) => (a.tipo === 'demo') - (b.tipo === 'demo'));
  }, [gimnasios, texto, ciudad, modalidad]);

  const limpiar = () => { setTexto(''); setCiudad(''); setModalidad(''); };
  const hayFiltros = texto || ciudad || modalidad;

  return (
    <section id="directorio" className={styles.directorio} aria-labelledby="directorio-titulo">
      <div className={styles.cabecera}>
        <div>
          <h2 id="directorio-titulo" className={styles.titulo}>Rocódromos</h2>
          <p className={styles.nota} aria-live="polite">
            {visibles.length === gimnasios.length
              ? `${reales} reales y ${gimnasios.length - reales} de ejemplo`
              : `${visibles.length} de ${gimnasios.length}`}
          </p>
        </div>
        <div className={styles.vistas} role="group" aria-label="Vista">
          <button type="button" aria-pressed={vista === 'lista'} onClick={() => setVista('lista')}>
            <List size={16} aria-hidden="true" /> Lista
          </button>
          <button type="button" aria-pressed={vista === 'mapa'} onClick={() => setVista('mapa')}>
            <MapIcon size={16} aria-hidden="true" /> Mapa
          </button>
        </div>
      </div>

      <div className={styles.filtros}>
        <label className={styles.buscador}>
          <Search size={17} aria-hidden="true" />
          <span className={styles.srOnly}>Buscar por nombre o ciudad</span>
          <input type="search" value={texto} onChange={(e) => setTexto(e.target.value)}
            placeholder="Nombre o ciudad" autoComplete="off" />
        </label>
        <label className={styles.ciudad}>
          <span className={styles.srOnly}>Ciudad</span>
          <select value={ciudad} onChange={(e) => setCiudad(e.target.value)}>
            <option value="">Todas las ciudades</option>
            {ciudades.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <div className={styles.chips} role="group" aria-label="Modalidad">
          {MODALIDADES.map((m) => (
            <button key={m.valor} type="button" aria-pressed={modalidad === m.valor}
              onClick={() => setModalidad(modalidad === m.valor ? '' : m.valor)}>
              {m.etiqueta}
            </button>
          ))}
        </div>
      </div>

      {visibles.length === 0 ? (
        <div className={styles.vacio}>
          <p>Ningún rocódromo coincide con la búsqueda.</p>
          {hayFiltros && <button type="button" onClick={limpiar}>Quitar filtros</button>}
        </div>
      ) : vista === 'lista' ? (
        <ul className={styles.rejilla}>
          {visibles.map((g) => <Tarjeta key={g.id} gym={g} />)}
        </ul>
      ) : (
        <div className={styles.mapa}>
          <GymMap gyms={visibles.map((g) => ({ id: g.id, nombre: g.nombre, lat: g.lat, lng: g.lng, ubicacion: g.ciudad }))} />
        </div>
      )}
    </section>
  );
}
