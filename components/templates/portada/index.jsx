import Link from 'next/link';
import { ArrowDown } from 'lucide-react';
import Directorio from './Directorio';
import EventosPortada from './EventosPortada';
import styles from './portada.module.scss';

// Home page (docs/design.md §7): a short header, a small carousel with the next events and the
// directory, which has the only search box. Occupancy and routes live on each gym's page.

function Hero({ resumen }) {
  return (
    <section className={styles.hero} aria-labelledby="hero-titulo">
      <h1 id="hero-titulo" className={styles.heroTitulo}>Encuentra rocódromo y mira qué pasa esta semana</h1>
      <p className={styles.heroTexto}>
        {resumen.reales} rocódromos reales en {resumen.ciudades} ciudades, con datos comprobados en su web.
      </p>
      <div className={styles.heroAcciones}>
        <a className={styles.botonClaro} href="#directorio">
          Ver los rocódromos <ArrowDown size={17} aria-hidden="true" />
        </a>
        {resumen.ejemplo > 0 && (
          <Link className={styles.botonVidrio} href="/rocodromos/demo-norte">Ver uno de ejemplo</Link>
        )}
      </div>
    </section>
  );
}

export default function Portada({ gimnasios, resumen, eventos }) {
  return (
    <div className={styles.pagina}>
      <Hero resumen={resumen} />

      {eventos.length > 0 && (
        <section className={styles.seccion} aria-labelledby="eventos-titulo">
          <EventosPortada eventos={eventos} />
        </section>
      )}

      <Directorio gimnasios={gimnasios} />
    </div>
  );
}
