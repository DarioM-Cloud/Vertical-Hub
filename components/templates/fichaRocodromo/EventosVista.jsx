'use client';

import { useState } from 'react';
import { CalendarDays, List } from 'lucide-react';
import CalendarioMes from '@/components/_base/ui/calendarioMes';
import Suscribir from '@/components/_base/ui/calendarioMes/Suscribir';
import styles from './ficha.module.scss';

/**
 * The gym's events as a list (`children`, rendered on the server) or as a month calendar, plus
 * the links to subscribe a calendar app to all of them.
 */
export default function EventosVista({ eventos, hoy, gymId, children }) {
  const [vista, setVista] = useState('lista');

  return (
    <>
      {eventos.length > 0 && (
        <div className={`${styles.vistasEventos} ${styles.contenido}`} role="group" aria-label="Ver eventos como">
          <button type="button" aria-pressed={vista === 'lista'} onClick={() => setVista('lista')}>
            <List size={15} aria-hidden="true" /> Lista
          </button>
          <button type="button" aria-pressed={vista === 'mes'} onClick={() => setVista('mes')}>
            <CalendarDays size={15} aria-hidden="true" /> Calendario
          </button>
        </div>
      )}
      {vista === 'mes'
        ? <div className={styles.contenido}><CalendarioMes eventos={eventos} hoy={hoy} /></div>
        : children}
      <div className={`${styles.suscribirEventos} ${styles.contenido}`}>
        <Suscribir ruta={`/feeds/rocodromos/${gymId}/eventos.ics`} texto="Suscribirse a sus eventos" />
      </div>
    </>
  );
}
