'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ChevronDown, Plus, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import FormAscension from '@/components/templates/escalador/FormAscension';
import SelectorEscala from '@/components/_base/ui/selectorEscala';
import { frescura } from '@/lib/catalogo';
import Grado, { RangoGrado } from '@/components/_base/ui/grado';
import styles from './muros.module.scss';

const TIPO = { boulder: 'Bloque', deportiva: 'Cuerda' };
const FILTROS = [
  { id: 'todos', texto: 'Todos' },
  { id: 'boulder', texto: 'Bloque' },
  { id: 'deportiva', texto: 'Cuerda' },
];

function renovado(muro) {
  if (muro.situacion === 'equipando') return 'Equipando: vías nuevas en breve';
  const { dias } = frescura(muro.ultimaRenovacion, muro.diasRenovacion);
  if (dias == null) return 'Sin fecha de renovación';
  if (dias === 0) return 'Renovado hoy';
  if (dias === 1) return 'Renovado ayer';
  return `Renovado hace ${dias} días`;
}

/** Walls as a compact list: one line each, routes shown only when the climber opens a wall. */
export default function Muros({ muros, ejemplo = false, gym = null }) {
  const [filtro, setFiltro] = useState('todos');
  const { user } = useAuth();
  const [apuntando, setApuntando] = useState(null);
  // Name of the route just logged: a short confirmation, since the dialog closes on success.
  const [apuntada, setApuntada] = useState(null);

  useEffect(() => {
    if (!apuntada) return undefined;
    const t = setTimeout(() => setApuntada(null), 6000);
    return () => clearTimeout(t);
  }, [apuntada]);
  // Logging needs a session and a gym to point at; without either the list stays read-only.
  const alApuntar = user && gym ? (muro, v) => setApuntando({
    rocodromoId: gym.id,
    rocodromoNombre: gym.nombre,
    viaId: v.id,
    viaNombre: v.colorNombre ? `${v.colorNombre} ${v.grado}` : v.grado,
    grado: v.grado,
    modalidad: muro.modalidad,
  }) : null;
  const tipos = new Set(muros.map((m) => m.modalidad));
  const visibles = muros.filter((m) => filtro === 'todos' || m.modalidad === filtro);
  const conVias = visibles.filter((m) => m.vias.length > 0 || m.situacion === 'equipando');
  const vacios = visibles.filter((m) => m.vias.length === 0 && m.situacion !== 'equipando');

  return (
    <section className={styles.muros} aria-labelledby="muros-titulo">
      <div className={styles.cabecera}>
        <h2 id="muros-titulo" className={styles.titulo}>
          Muros y vías {ejemplo && <span className={styles.ejemplo}>Ejemplo</span>}
        </h2>
        <div className={styles.herramientas}>
          {tipos.size > 1 && (
            <div className={styles.chips} role="group" aria-label="Filtrar muros por tipo">
              {FILTROS.map((f) => (
                <button key={f.id} type="button" className={styles.chip} aria-pressed={filtro === f.id}
                  onClick={() => setFiltro(f.id)}>
                  {f.texto}
                </button>
              ))}
            </div>
          )}
          {tipos.has('boulder') && <SelectorEscala />}
        </div>
      </div>

      {gym && !user && (
        <p className={styles.apuntarAviso}>
          <Link href={`/login?next=/rocodromos/${gym.id}`}>Inicia sesión</Link> para apuntar las vías que hagas en tu cuadernillo.
        </p>
      )}

      <ul className={styles.lista}>
        {conVias.map((m) => <FilaMuro key={m.id} muro={m} alApuntar={alApuntar} />)}
      </ul>

      {alApuntar && (
        <FormAscension abierto={apuntando !== null} via={apuntando} alCerrar={() => setApuntando(null)}
          alGuardar={() => setApuntada(apuntando?.viaNombre ?? 'La vía')} />
      )}

      <div className={styles.confirmacionZona} role="status" aria-live="polite">
        {apuntada && (
          <p className={styles.confirmacion}>
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>{apuntada} apuntada en tu cuadernillo. <Link href="/perfil">Ver cuadernillo</Link></span>
            <button type="button" onClick={() => setApuntada(null)} aria-label="Cerrar aviso">
              <X size={16} aria-hidden="true" />
            </button>
          </p>
        )}
      </div>

      {/* Open walls with no routes yet add nothing to read: one folded line instead of a row each. */}
      {vacios.length > 0 && (
        <details className={styles.vacios}>
          <summary>
            {vacios.length} {vacios.length === 1 ? 'muro más' : 'muros más'} sin vías publicadas todavía
            <ChevronDown size={16} className={styles.flecha} aria-hidden="true" />
          </summary>
          <p>{vacios.map((m) => (m.zona ? `${m.nombre} (${m.zona})` : m.nombre)).join(' · ')}</p>
        </details>
      )}
    </section>
  );
}

function FilaMuro({ muro: m, alApuntar }) {
  const nivel = m.situacion === 'equipando' ? 'equipando' : frescura(m.ultimaRenovacion, m.diasRenovacion).nivel;
  return (
    <li>
      <details className={styles.muro}>
        <summary className={styles.resumen}>
          <span className={`${styles.estado} ${styles[nivel]}`} aria-hidden="true" />
          <span className={styles.nombre}>
            {m.nombre}
            {m.zona && <span className={styles.zona}> · {m.zona}</span>}
          </span>
          <span className={styles.tipo}>{TIPO[m.modalidad]}</span>
          <span className={styles.datos}>
            {m.vias.length > 0
              ? <>{m.vias.length} {m.vias.length === 1 ? 'vía' : 'vías'} · <RangoGrado rango={m.rango} modalidad={m.modalidad} /></>
              : 'Sin vías publicadas'}
            <span className={styles.renovado}>{renovado(m)}</span>
          </span>
          <ChevronDown size={18} className={styles.flecha} aria-hidden="true" />
        </summary>
        {m.vias.length > 0 ? (
          <ul className={styles.vias}>
            {m.vias.map((v) => (
              <li key={v.id} className={styles.via}>
                <strong><Grado grado={v.grado} modalidad={m.modalidad} /></strong>
                {v.colorNombre && <span className={styles.presa}>{v.colorNombre.toLowerCase()}</span>}
                {alApuntar && (
                  <button type="button" className={styles.apuntar} onClick={() => alApuntar(m, v)}
                    aria-label={`Apuntar ${v.colorNombre ? `${v.colorNombre.toLowerCase()} ` : ''}${v.grado} en tu cuadernillo`}>
                    <Plus size={14} aria-hidden="true" /> Apuntar
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.sinVias}>Vías nuevas en breve: el muro se está equipando.</p>
        )}
      </details>
    </li>
  );
}