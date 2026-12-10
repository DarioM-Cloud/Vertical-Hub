import Link from 'next/link';
import { Clock, ExternalLink, Info, MapPin, Navigation, RefreshCw, TriangleAlert, Users } from 'lucide-react';
import GymMap from '@/components/_base/ui/map';
import Migas, { INICIO, ROCODROMOS } from '@/components/_base/ui/migas';
import { fechaLarga, haceDias } from '@/lib/formato';
import TarjetaEvento from '@/components/_base/cards/tarjetaEvento';
import TarjetaVia from '@/components/_base/cards/tarjetaVia';
import Carrusel from '@/components/_base/ui/carrusel';
import { Aparecer, BarraAnimada, Contador } from '@/components/_base/ui/efectos';
import EventosVista from './EventosVista';
import Muros from './Muros';
import styles from './ficha.module.scss';

// Gym page (docs/design.md §7). Server component: data comes ready from lib/server/ficha.js and
// only the grade labels, the carousel and the wall filter run in the browser.

const MODALIDADES = { boulder: 'Boulder', deportiva: 'Deportiva', autobelay: 'Autobelay' };
const NIVELES = { tranquilo: 'Tranquilo', normal: 'Ambiente normal', lleno: 'Muy lleno' };
const hora = (h) => `${String(h).padStart(2, '0')}:00`;

function comoLlegar(gym) {
  return `https://www.google.com/maps/dir/?api=1&destination=${gym.lat},${gym.lng}`;
}

function Portada({ gym }) {
  const { foto } = gym;
  return (
    <header className={styles.portada}>
      {foto?.url ? (
        // eslint-disable-next-line @next/next/no-img-element -- images are unoptimised by design (next.config.mjs)
        <img
          className={styles.portadaFoto}
          src={foto.url}
          fetchPriority="high"
          alt={foto.ilustrativa ? `Foto ilustrativa de un rocódromo; no es ${gym.nombre}` : `${gym.nombre}`}
        />
      ) : (
        <div className={styles.portadaPatron} aria-hidden="true" />
      )}
      <div className={styles.portadaVelo} aria-hidden="true" />

      <div className={styles.portadaContenido}>
        <Migas sobreFoto className={styles.migas} items={[INICIO, ROCODROMOS, { texto: gym.nombre }]} />
        <h1 className={styles.titulo}>{gym.nombre}</h1>
        <p className={styles.lugar}>
          {gym.direccion ?? gym.ciudad}
          {gym.provincia && gym.provincia !== gym.ciudad && !gym.direccion ? `, ${gym.provincia}` : ''}
        </p>
        <ul className={styles.etiquetas} aria-label="Modalidades">
          {gym.modalidades.map((m) => <li key={m}>{MODALIDADES[m] ?? m}</li>)}
          {gym.tipo === 'demo' && <li className={styles.etiquetaDemo}>Rocódromo de ejemplo</li>}
        </ul>
        <div className={styles.acciones}>
          <a className={styles.botonClaro} href={comoLlegar(gym)} target="_blank" rel="noopener noreferrer">
            <Navigation size={16} aria-hidden="true" /> Cómo llegar
          </a>
          {gym.web && (
            <a className={styles.botonVidrio} href={gym.web} target="_blank" rel="noopener noreferrer">
              Web oficial <ExternalLink size={15} aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      {foto?.url && (
        <p className={styles.credito}>
          {foto.ilustrativa && <>Foto ilustrativa, no es este rocódromo · </>}
          {foto.fuenteUrl ? <a href={foto.fuenteUrl} target="_blank" rel="noopener noreferrer">{foto.autor}</a> : foto.autor}
          {foto.licencia && (
            <>
              {' · '}
              {foto.licenciaUrl
                ? <a href={foto.licenciaUrl} target="_blank" rel="noopener noreferrer">{foto.licencia}</a>
                : foto.licencia}
            </>
          )}
        </p>
      )}
    </header>
  );
}

function Anuncios({ anuncios }) {
  if (!anuncios.length) return null;
  return (
    <ul className={styles.anuncios}>
      {anuncios.map((a) => (
        <li key={a.id} className={`${styles.anuncio} ${a.tipo === 'alerta' ? styles.anuncioAlerta : ''}`}>
          {a.tipo === 'alerta' ? <TriangleAlert size={18} aria-hidden="true" /> : <Info size={18} aria-hidden="true" />}
          <span><strong>{a.titulo}</strong>{a.mensaje}</span>
        </li>
      ))}
    </ul>
  );
}

function Ahora({ ahora }) {
  const { aforo, horario, ultimaRenovacion } = ahora;
  return (
    <dl className={styles.ahora} aria-label="Ahora en el rocódromo">
      {aforo && (
        <div className={styles.tile}>
          <dt><Users size={15} aria-hidden="true" /> Aforo estimado <span className={styles.rotuloEjemplo}>Ejemplo</span></dt>
          <dd>
            <span className={styles.tileValor}><Contador valor={aforo.dentro} /> de {aforo.capacidad}</span>
            <BarraAnimada valor={aforo.dentro} max={aforo.capacidad} etiqueta="Ocupación estimada"
              className={`${styles.barra} ${styles[`aforo-${aforo.nivel}`]}`} />
            <span className={styles.tileNota}>
              {NIVELES[aforo.nivel]}
              {aforo.habitual != null && ` · a esta hora suele haber ${aforo.habitual}`}
            </span>
          </dd>
        </div>
      )}
      {horario && (
        <div className={styles.tile}>
          <dt><Clock size={15} aria-hidden="true" /> Hoy</dt>
          <dd>
            <span className={styles.tileValor}>
              <span className={`${styles.punto} ${horario.abierto ? styles.abierto : styles.cerrado}`} aria-hidden="true" />
              {horario.abierto ? 'Abierto' : 'Cerrado'}
            </span>
            <span className={styles.tileNota}>De {hora(horario.desde)} a {hora(horario.hasta)}</span>
          </dd>
        </div>
      )}
      {ultimaRenovacion && (
        <div className={styles.tile}>
          <dt><RefreshCw size={15} aria-hidden="true" /> Última renovación</dt>
          <dd>
            <span className={styles.tileValor}>{ultimaRenovacion.muro}</span>
            <span className={styles.tileNota}>Vías nuevas {haceDias(ultimaRenovacion.fecha)}</span>
          </dd>
        </div>
      )}
    </dl>
  );
}

function Eventos({ eventos, hoy, gymId }) {
  return (
    <section className={`${styles.seccion} ${styles.tarjeta}`} aria-labelledby="eventos-titulo">
      <h2 id="eventos-titulo" className={styles.seccionTitulo}>Próximos eventos <span className={styles.rotuloEjemplo}>Ejemplo</span></h2>
      <EventosVista eventos={eventos} hoy={hoy} gymId={gymId}>
        {eventos.length === 0 ? (
          <p className={`${styles.vacio} ${styles.contenido}`}>No hay eventos anunciados.</p>
        ) : (
          <ul className={`${styles.eventos} ${styles.contenido}`}>
            {eventos.map((e, i) => <li key={e.id}><Aparecer indice={i}><TarjetaEvento evento={e} /></Aparecer></li>)}
          </ul>
        )}
      </EventosVista>
    </section>
  );
}

function Fuente({ gym }) {
  if (!gym.fuente) return null;
  return (
    <p className={styles.fuente}>
      Datos comprobados {gym.verificadoEn ? `el ${fechaLarga.format(new Date(gym.verificadoEn))} ` : ''}en{' '}
      <a href={gym.fuente} target="_blank" rel="noopener noreferrer">su web</a>.
      Si algo ha cambiado, la web del rocódromo manda.
    </p>
  );
}

function InfoPractica({ gym }) {
  return (
    <section className={`${styles.seccion} ${styles.tarjeta}`} aria-labelledby="info-titulo">
      <h2 id="info-titulo" className={styles.seccionTitulo}>Información práctica</h2>
      <dl className={`${styles.info} ${styles.contenido}`}>
        {gym.horario && <div><dt>Horario</dt><dd>{gym.horario}</dd></div>}
        {gym.servicios.length > 0 && (
          <div>
            <dt>Servicios</dt>
            <dd><ul className={styles.servicios}>{gym.servicios.map((s) => <li key={s}>{s}</li>)}</ul></dd>
          </div>
        )}
        <div><dt>Dónde está</dt><dd>{gym.direccion ?? `${gym.ciudad} (ubicación aproximada)`}</dd></div>
      </dl>
      <div className={styles.mapa}>
        <GymMap gyms={[{ id: gym.id, nombre: gym.nombre, lat: gym.lat, lng: gym.lng, ubicacion: gym.ciudad }]} />
      </div>
      <Fuente gym={gym} />
    </section>
  );
}

/** A real gym of the directory: facts only, no invented content (docs/concept.md §4). */
function FichaDirectorio({ gym }) {
  return (
    <div className={styles.pagina}>
      <Portada gym={gym} />
      <div className={styles.directorio}>
        <section className={styles.tarjeta} aria-labelledby="info-titulo">
          <h2 id="info-titulo" className={styles.seccionTitulo}>Información</h2>
          <dl className={`${styles.info} ${styles.contenido}`}>
            <div>
              <dt><MapPin size={14} aria-hidden="true" /> Dirección</dt>
              <dd>{gym.direccion ?? gym.ciudad}</dd>
            </div>
            {gym.modalidades.length > 0 && (
              <div><dt>Modalidades</dt><dd>{gym.modalidades.map((m) => MODALIDADES[m] ?? m).join(', ')}</dd></div>
            )}
            {gym.web && (
              <div>
                <dt>Horarios, precios y reservas</dt>
                <dd><a href={gym.web} target="_blank" rel="noopener noreferrer">En su web oficial</a></dd>
              </div>
            )}
          </dl>
          <div className={styles.aunNo}>
            <p><strong>Este rocódromo aún no publica en Vertical Hub.</strong> Cuando lo haga, aquí verás:</p>
            <ul>
              <li>sus muros y vías, con cada renovación,</li>
              <li>las vías más repetidas de la semana,</li>
              <li>sus eventos y el aforo estimado.</li>
            </ul>
          </div>
          <Fuente gym={gym} />
        </section>
        <div className={styles.mapaGrande}>
          <GymMap gyms={[{ id: gym.id, nombre: gym.nombre, lat: gym.lat, lng: gym.lng, ubicacion: gym.ciudad }]} />
        </div>
      </div>
    </div>
  );
}

export default function FichaRocodromo({ gym, ahora, hoy, repetidas = [], muros = [], eventos = [], anuncios = [] }) {
  if (gym.tipo !== 'demo') return <FichaDirectorio gym={gym} />;

  return (
    <div className={styles.pagina}>
      <Portada gym={gym} />
      <p className={styles.avisoEjemplo}>
        <strong>Rocódromo de ejemplo.</strong> No existe: sus vías, renovaciones, eventos y aforo son datos de
        muestra para enseñar cómo funciona Vertical Hub.
      </p>
      <Anuncios anuncios={anuncios} />
      <Ahora ahora={ahora} />

      {repetidas.length > 0 && (
        <section className={styles.seccion} aria-labelledby="repetidas-titulo">
          <Carrusel etiqueta="Vías más repetidas" columna="200px" columnaMovil="72%" cabecera={(
            <>
              <h2 id="repetidas-titulo" className={styles.seccionTitulo}>
                Más repetidas esta semana <span className={styles.rotuloEjemplo}>Ejemplo</span>
              </h2>
              <p className={styles.seccionNota}>Las vías que más gente ha encadenado desde el lunes.</p>
            </>
          )}>
            {repetidas.map((v, i) => (
              <li key={v.id}>
                <Aparecer indice={i} giro>
                  <TarjetaVia via={v} posicion={i + 1} maximo={repetidas[0].repeticiones} />
                </Aparecer>
              </li>
            ))}
          </Carrusel>
        </section>
      )}

      <div className={styles.cuerpo}>
        <div className={styles.areaMuros}><Muros muros={muros} ejemplo gym={{ id: gym.id, nombre: gym.nombre }} /></div>
        <div className={styles.areaEventos}><Eventos eventos={eventos} hoy={hoy} gymId={gym.id} /></div>
        <div className={styles.areaInfo}><InfoPractica gym={gym} /></div>
      </div>
    </div>
  );
}
