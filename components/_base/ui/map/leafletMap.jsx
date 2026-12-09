'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import Link from 'next/link';
import { useEffect, useMemo } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import styles from './map.module.scss';

// Centre of Spain, used when no gym has coordinates.
const DEFAULT_CENTER = [40.4168, -3.7038];
const DEFAULT_ZOOM = 6;

// OpenStreetMap tiles need no key or billing; the attribution is required by its licence (ODbL).
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// A CSS marker avoids Leaflet's default PNG icons, whose paths break under bundlers.
const gymIcon = L.divIcon({
  className: styles.marker,
  html: '<span aria-hidden="true"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -28],
});

const hasCoordinates = (gym) => Number.isFinite(gym.lat) && Number.isFinite(gym.lng);

// MapContainer props are read only once, so the view follows the filtered list from inside the map.
function FitToGyms({ points }) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    } else if (points.length === 1) {
      map.setView(points[0], 13);
    } else {
      map.fitBounds(points, { padding: [40, 40] });
    }
  }, [map, points]);

  return null;
}

export default function LeafletMap({ gyms }) {
  const located = useMemo(() => gyms.filter(hasCoordinates), [gyms]);
  const points = useMemo(() => located.map((gym) => [gym.lat, gym.lng]), [located]);

  return (
    <MapContainer
      className={styles.map}
      center={DEFAULT_CENTER}
      zoom={DEFAULT_ZOOM}
      scrollWheelZoom={false}
      aria-label="Mapa de rocódromos"
    >
      <TileLayer url={TILE_URL} attribution={ATTRIBUTION} />
      <FitToGyms points={points} />
      {located.map((gym) => (
        <Marker
          key={gym.id}
          position={[gym.lat, gym.lng]}
          icon={gymIcon}
          title={gym.nombre}
        >
          <Popup>
            <strong>{gym.nombre}</strong>
            {gym.ubicacion ? <span className={styles.popupPlace}>{gym.ubicacion}</span> : null}
            <Link href={`/rocodromos/${gym.id}`}>Ver rocódromo</Link>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
