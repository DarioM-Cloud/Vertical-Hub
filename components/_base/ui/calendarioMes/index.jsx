'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Clock, MapPin } from 'lucide-react';
import { CATEGORIAS, diaDelEvento, horarioTexto, moverMes, semanasDelMes } from '@/lib/eventos';
import styles from './calendarioMes.module.scss';

const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const nombreMes = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const diaLargo = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

const aMes = (dia) => ({ anio: Number(dia.slice(0, 4)), mes: Number(dia.slice(5, 7)) });
const mismoMes = (dia, { anio, mes }) => dia.startsWith(`${anio}-${String(mes).padStart(2, '0')}`);
const fechaUtc = (dia) => new Date(`${dia}T12:00:00Z`);
// Only the first letter: CSS `capitalize` would also turn "de" into "De".
const mayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

/**
 * A month grid of events: days with events are marked and, when chosen, list their events below.
 * `hoy` ("YYYY-MM-DD", from the server, so server and browser render the same) opens the month
 * of the next event, or the current one. `conGym` adds the gym to each event; `accion(evento)`
 * may add a control next to each one (for example, removing it from a personal calendar).
 */
export default function CalendarioMes({ eventos, hoy, conGym = false, vacio = 'No hay eventos este mes.', accion = null }) {
  const porDia = useMemo(() => {
    const mapa = new Map();
    for (const e of eventos) {
      const dia = diaDelEvento(e.fechaEvento);
      mapa.set(dia, [...(mapa.get(dia) ?? []), e]);
    }
    return mapa;
  }, [eventos]);

  const proximo = [...porDia.keys()].sort().find((d) => d >= hoy) ?? null;
  const [mes, setMes] = useState(() => aMes(proximo ?? hoy));
  const [elegido, setElegido] = useState(proximo);

  const semanas = semanasDelMes(mes.anio, mes.mes);
  const delMes = [...porDia.keys()].filter((d) => mismoMes(d, mes)).sort();
  // The chosen day, or every event of the month when no day is chosen.
  const lista = elegido && mismoMes(elegido, mes) ? (porDia.get(elegido) ?? []) : delMes.flatMap((d) => porDia.get(d));

  const cambiarMes = (paso) => {
    setMes((m) => moverMes(m, paso));
    setElegido(null);
  };

  return (
    <div className={styles.calendario}>
      <div className={styles.cabecera}>
        <button type="button" className={styles.flecha} onClick={() => cambiarMes(-1)} aria-label="Mes anterior">
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <p className={styles.mes} aria-live="polite">{mayuscula(nombreMes.format(fechaUtc(`${mes.anio}-${String(mes.mes).padStart(2, '0')}-01`)))}</p>
        <button type="button" className={styles.flecha} onClick={() => cambiarMes(1)} aria-label="Mes siguiente">
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>

      <table className={styles.rejilla}>
        <thead>
          <tr>{DIAS.map((d, i) => <th key={d} scope="col"><abbr title={DIAS_LARGOS[i]}>{d}</abbr></th>)}</tr>
        </thead>
        <tbody>
          {semanas.map((semana) => (
            <tr key={semana.find(Boolean)}>
              {semana.map((dia, i) => {
                if (!dia) return <td key={`vacio-${i}`} />;
                const delDia = porDia.get(dia) ?? [];
                const numero = Number(dia.slice(8));
                const clases = [
                  styles.dia,
                  dia === hoy ? styles.hoy : '',
                  dia < hoy ? styles.pasado : '',
                  dia === elegido ? styles.elegido : '',
                ].join(' ');
                return (
                  <td key={dia}>
                    {delDia.length > 0 ? (
                      <button type="button" className={`${clases} ${styles.conEventos}`} aria-pressed={dia === elegido}
                        onClick={() => setElegido(dia === elegido ? null : dia)}
                        aria-label={`${diaLargo.format(fechaUtc(dia))}: ${delDia.length} ${delDia.length === 1 ? 'evento' : 'eventos'}`}>
                        {numero}
                        <span className={styles.puntos} aria-hidden="true">
                          {delDia.slice(0, 3).map((e) => <span key={e.id} className={styles[e.categoria ?? 'otro']} />)}
                        </span>
                      </button>
                    ) : (
                      <span className={clases}>{numero}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <p className={styles.resumen}>
        {elegido && mismoMes(elegido, mes) ? mayuscula(diaLargo.format(fechaUtc(elegido))) : 'Todo el mes'}
      </p>
      {lista.length === 0 ? (
        <p className={styles.vacio}>{vacio}</p>
      ) : (
        <ul className={styles.lista}>
          {lista.map((e) => (
            <li key={`${e.gymId}-${e.id}`} className={`${styles.evento} ${diaDelEvento(e.fechaEvento) < hoy ? styles.pasado : ''}`}>
              <span className={`${styles.marca} ${styles[e.categoria ?? 'otro']}`} aria-hidden="true" />
              <div className={styles.eventoTexto}>
                <Link href={`/rocodromos/${e.gymId}/eventos/${e.id}`} className={styles.eventoTitulo}>{e.titulo}</Link>
                <p className={styles.eventoDato}>
                  <Clock size={13} aria-hidden="true" />
                  {Number(diaDelEvento(e.fechaEvento).slice(8))} · {CATEGORIAS[e.categoria ?? 'otro']}
                  {horarioTexto(e.horaInicio, e.horaFin) ? ` · ${horarioTexto(e.horaInicio, e.horaFin)}` : ''}
                </p>
                {conGym && (
                  <p className={styles.eventoDato}><MapPin size={13} aria-hidden="true" /> {e.gym} · {e.ciudad}</p>
                )}
              </div>
              {accion?.(e)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
