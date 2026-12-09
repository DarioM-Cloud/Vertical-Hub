import Link from 'next/link';
import { ArrowUpRight, Clock, MapPin, Ticket, Users } from 'lucide-react';
import { BarraAnimada } from '@/components/_base/ui/efectos';
import { CATEGORIAS, horarioTexto, precioTexto } from '@/lib/eventos';
import { diaMes, diaSemanaMayuscula, mes } from '@/lib/formato';
import styles from './tarjetaEvento.module.scss';

/** "Quedan 12 plazas", "Completo" or "Sin límite de plazas". */
export function plazasTexto(plazas, ocupadas) {
  if (!plazas) return 'Sin límite de plazas';
  const libres = plazas - (ocupadas ?? 0);
  if (libres <= 0) return 'Completo';
  return libres === 1 ? 'Queda 1 plaza' : `Quedan ${libres} plazas`;
}

/**
 * One event as a card that opens its page. `conGym` adds the gym, for lists that mix gyms;
 * `compacta` leaves places and price for the event page.
 */
export default function TarjetaEvento({ evento, conGym = false, compacta = false }) {
  const fecha = new Date(evento.fechaEvento);
  const categoria = evento.categoria ?? 'otro';
  const horario = horarioTexto(evento.horaInicio, evento.horaFin);
  const precio = precioTexto(evento.precio);
  const ocupadas = evento.plazasOcupadas ?? 0;
  const pocas = evento.plazas && evento.plazas - ocupadas <= Math.max(3, evento.plazas * 0.15);

  return (
    <Link className={`${styles.tarjeta} ${styles[categoria]} ${compacta ? styles.compacta : ''}`}
      href={`/rocodromos/${evento.gymId}/eventos/${evento.id}`}>
      <div className={styles.banda}>
        <span className={styles.categoria}>{CATEGORIAS[categoria]}</span>
        <ArrowUpRight size={18} className={styles.flecha} aria-hidden="true" />
      </div>
      <div className={styles.cuerpo}>
        <time className={styles.fecha} dateTime={evento.fechaEvento}>
          <span className={styles.dia}>{diaMes.format(fecha)}</span>
          <span className={styles.mes}>{mes(evento.fechaEvento)}</span>
        </time>
        <h3 className={styles.titulo}>{evento.titulo}</h3>
        <p className={styles.dato}>
          <Clock size={14} aria-hidden="true" />
          {diaSemanaMayuscula(fecha)}{horario ? `, ${horario}` : ''}
        </p>
        {conGym && (
          <p className={styles.dato}><MapPin size={14} aria-hidden="true" /> {evento.gym} · {evento.ciudad}</p>
        )}
        {!compacta && (
          <div className={styles.pie}>
            <div className={styles.pieFila}>
              <span className={`${styles.plazas} ${pocas ? styles.pocas : ''}`}>
                <Users size={14} aria-hidden="true" /> {plazasTexto(evento.plazas, ocupadas)}
              </span>
              {precio && <span className={styles.precio}><Ticket size={14} aria-hidden="true" /> {precio}</span>}
            </div>
            {evento.plazas > 0 && (
              <BarraAnimada valor={ocupadas} max={evento.plazas} etiqueta="Plazas ocupadas"
                className={`${styles.barra} ${pocas ? styles.pocas : ''}`} />
            )}
          </div>
        )}
      </div>
    </Link>
  );
}
