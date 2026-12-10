'use client';

import { useSyncExternalStore } from 'react';
import { CalendarPlus, Download } from 'lucide-react';
import styles from './suscribir.module.scss';

const sinCambios = () => () => {};

/** The site's host, read only in the browser: the server renders the links without it first. */
function useHost() {
  return useSyncExternalStore(sinCambios, () => window.location.host, () => null);
}

/**
 * Links that subscribe a calendar app to a feed (`ruta`, an .ics path of this site): Google
 * Calendar, the device's own app through webcal://, and a plain download. Subscribed calendars
 * refresh on their own, so new events arrive without coming back to the site.
 */
export default function Suscribir({ ruta, texto = 'Suscribirse' }) {
  const host = useHost();
  const webcal = host ? `webcal://${host}${ruta}` : null;
  const google = webcal ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}` : null;

  return (
    <div className={styles.suscribir}>
      <a className={styles.principal} href={webcal ?? ruta} aria-disabled={!webcal}>
        <CalendarPlus size={16} aria-hidden="true" /> {texto}
      </a>
      <div className={styles.secundarios}>
        <a href={google ?? ruta} target="_blank" rel="noopener noreferrer" aria-disabled={!google}>Google Calendar</a>
        <a href={ruta} download>
          <Download size={14} aria-hidden="true" /> Descargar .ics
        </a>
      </div>
    </div>
  );
}
