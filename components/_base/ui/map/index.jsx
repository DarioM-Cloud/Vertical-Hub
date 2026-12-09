'use client';

import dynamic from 'next/dynamic';
import styles from './map.module.scss';

// Leaflet touches `window` when it loads, so the map only renders in the browser.
const LeafletMap = dynamic(() => import('./leafletMap'), {
  ssr: false,
  loading: () => (
    <div className={styles.placeholder} role="status">
      Cargando mapa...
    </div>
  ),
});

export default function GymMap({ gyms = [] }) {
  return <LeafletMap gyms={gyms} />;
}
