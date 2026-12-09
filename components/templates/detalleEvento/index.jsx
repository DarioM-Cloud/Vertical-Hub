import Link from 'next/link';
import { CalendarPlus, ChevronRight, Navigation } from 'lucide-react';
import TarjetaEvento, { plazasTexto } from '@/components/_base/cards/tarjetaEvento';
import GymMap from '@/components/_base/ui/map';
import { Aparecer } from '@/components/_base/ui/efectos';
import { CATEGORIAS, NIVELES, horarioTexto, precioTexto } from '@/lib/eventos';
import { diaSemanaMayuscula, fechaLarga } from '@/lib/formato';
import Compartir from './Compartir';
import styles from './detalleEvento.module.scss';

// Event page. Server component: everything comes ready from lib/server/evento.js; only the share
// button and the map run in the browser.

function Datos({ evento, gym }) {
  const fecha = new Date(evento.fechaEvento);
  const horario = horarioTexto(evento.horaInicio, evento.horaFin);
  const precio = precioTexto(evento.precio);
  const ocupacion = evento.plazas ? Math.round(((evento.plazasOcupadas ?? 0) / evento.plazas) * 100) : null;

  return (
    <dl className={styles.datos}>
      <div>
        <dt>Cuándo</dt>
        <dd>
          {diaSemanaMayuscula(fecha)}, {fechaLarga.format(fecha)}
          {horario && <><br />{horario}</>}
        </dd>
      </div>
      <div>
        <dt>Dónde</dt>
        <dd>
          <Link href={`/rocodromos/${gym.id}`}>{gym.nombre}</Link>
          <br />{[gym.direccion, gym.ciudad].filter(Boolean).join(', ')}
        </dd>
      </div>
      {evento.nivel && <div><dt>Nivel</dt><dd>{NIVELES[evento.nivel]}</dd></div>}
      {precio && <div><dt>Precio</dt><dd>{precio}</dd></div>}
      <div>
        <dt>Plazas</dt>
        <dd>
          {plazasTexto(evento.plazas, evento.plazasOcupadas)}
          {evento.plazas && <span className={styles.plazasTotal}> de {evento.plazas}</span>}
          {ocupacion != null && (
            <span className={styles.barra} role="meter" aria-valuemin={0} aria-valuemax={evento.plazas}
              aria-valuenow={evento.plazasOcupadas ?? 0} aria-label="Plazas ocupadas">
              <span style={{ width: `${Math.max(2, ocupacion)}%` }} />
            </span>
          )}
        </dd>
      </div>
    </dl>
  );
}

export default function DetalleEvento({ evento, gym, otros = [] }) {
  const categoria = evento.categoria ?? 'otro';
  const comoLlegar = `https://www.google.com/maps/dir/?api=1&destination=${gym.lat},${gym.lng}`;

  return (
    <div className={styles.pagina}>
      <nav aria-label="Migas de pan" className={styles.migas}>
        <ol>
          <li><Link href="/">Inicio</Link><ChevronRight size={14} aria-hidden="true" /></li>
          <li><Link href={`/rocodromos/${gym.id}`}>{gym.nombre}</Link><ChevronRight size={14} aria-hidden="true" /></li>
          <li aria-current="page">{evento.titulo}</li>
        </ol>
      </nav>

      <header className={`${styles.cabecera} ${styles[categoria]}`}>
        <p className={styles.etiquetas}>
          <span>{CATEGORIAS[categoria]}</span>
          {evento.ejemplo && <span className={styles.ejemplo}>Ejemplo</span>}
        </p>
        <h1 className={styles.titulo}>{evento.titulo}</h1>
        <p className={styles.subtitulo}>{gym.nombre} · {gym.ciudad}</p>
      </header>

      {evento.pasado && (
        <p className={styles.avisoPasado} role="status">Este evento ya pasó. Abajo tienes los próximos de {gym.nombre}.</p>
      )}
      {evento.ejemplo && (
        <p className={styles.avisoEjemplo}>
          <strong>Evento de ejemplo.</strong> El rocódromo y el evento no existen: las plazas ocupadas se simulan para
          enseñar cómo funciona Vertical Hub.
        </p>
      )}

      <div className={styles.cuerpo}>
        <div className={styles.principal}>
          <section aria-labelledby="sobre-titulo">
            <h2 id="sobre-titulo" className={styles.seccionTitulo}>Sobre el evento</h2>
            <p className={styles.texto}>{evento.mensaje}</p>
          </section>
          {evento.inscripcion && (
            <section aria-labelledby="inscripcion-titulo">
              <h2 id="inscripcion-titulo" className={styles.seccionTitulo}>Cómo apuntarse</h2>
              <p className={styles.texto}>{evento.inscripcion}</p>
            </section>
          )}
          <section aria-labelledby="lugar-titulo">
            <h2 id="lugar-titulo" className={styles.seccionTitulo}>Cómo llegar</h2>
            <div className={styles.mapa}>
              <GymMap gyms={[{ id: gym.id, nombre: gym.nombre, lat: gym.lat, lng: gym.lng, ubicacion: gym.ciudad }]} />
            </div>
          </section>
        </div>

        <aside className={styles.lateral} aria-label="Datos del evento">
          <Datos evento={evento} gym={gym} />
          <div className={styles.acciones}>
            {!evento.pasado && (
              <a className={styles.botonPrincipal} href={`/rocodromos/${gym.id}/eventos/${evento.id}/calendario.ics`} download>
                <CalendarPlus size={17} aria-hidden="true" /> Añadir al calendario
              </a>
            )}
            <a className={styles.botonSecundario} href={comoLlegar} target="_blank" rel="noopener noreferrer">
              <Navigation size={17} aria-hidden="true" /> Cómo llegar
            </a>
            <Compartir titulo={evento.titulo} />
          </div>
        </aside>
      </div>

      {otros.length > 0 && (
        <section className={styles.otros} aria-labelledby="otros-titulo">
          <h2 id="otros-titulo" className={styles.seccionTitulo}>Más eventos en {gym.nombre}</h2>
          <ul className={styles.rejilla}>
            {otros.map((e, i) => <li key={e.id}><Aparecer indice={i}><TarjetaEvento evento={e} /></Aparecer></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
