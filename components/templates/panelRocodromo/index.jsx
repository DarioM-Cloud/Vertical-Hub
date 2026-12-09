'use client';

import { useId, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  CalendarPlus, Check, ExternalLink, Plus, RefreshCw, Trash2, Undo2, Users, X,
} from 'lucide-react';
import { borrarAviso, cancelarRenovacion, crearEvento, empezarRenovacion, publicarRenovacion } from '@/lib/actions/cms';
import { COLORES, frescura } from '@/lib/catalogo';
import { CATEGORIAS, NIVELES as NIVELES_EVENTO } from '@/lib/eventos';
import { etiquetaGrado, opcionesGrado } from '@/lib/grados';
import { useEscala } from '@/hooks/useEscala';
import SelectorEscala from '@/components/_base/ui/selectorEscala';
import styles from './panelRocodromo.module.scss';

const ERRORES = {
  forbidden: 'Tu sesión no tiene permiso para este rocódromo. Vuelve a entrar.',
  bad_request: 'Revisa los datos e inténtalo otra vez.',
  not_found: 'Ese elemento ya no existe. Recarga la página.',
  not_resetting: 'Ese muro no está en renovación.',
  bad_date: 'Elige una fecha entre hoy y dentro de un año.',
  bad_grade: 'Algún grado no corresponde a este muro. Revisa la lista.',
  bad_hours: 'El evento tiene que acabar después de empezar.',
};
const TIPO_MURO = { boulder: 'Bloque', deportiva: 'Cuerda' };
const ERROR_GENERICO = 'No se ha podido guardar. Inténtalo otra vez.';

const MODALIDADES = { boulder: 'Boulder', deportiva: 'Deportiva', autobelay: 'Autobelay' };
const NIVELES = { tranquilo: 'Tranquilo', normal: 'Ambiente normal', lleno: 'Muy lleno' };
const FILTROS = [
  { id: 'todos', texto: 'Todos' },
  { id: 'equipando', texto: 'Equipando' },
  { id: 'pendiente', texto: 'Toca renovar' },
];
// A typical spread for a new wall; these Font grades are also exact V grades (V2 to V5).
const VIAS_INICIALES = {
  boulder: [
    { grado: '5+', color: 'amarillo' },
    { grado: '6A', color: 'verde' },
    { grado: '6B', color: 'azul' },
    { grado: '6C', color: 'rojo' },
  ],
  deportiva: [
    { grado: '5c', color: 'amarillo' },
    { grado: '6a', color: 'verde' },
    { grado: '6b', color: 'azul' },
    { grado: '6c', color: 'rojo' },
  ],
};

const fechaLarga = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });

function haceDias(dias) {
  if (dias == null) return 'sin fecha';
  if (dias === 0) return 'hoy';
  if (dias === 1) return 'ayer';
  return `hace ${dias} días`;
}

/** "6A a 7B", or "V3 a V8" for boulders when the climber prefers V; one grade when both ends match. */
function rangoTexto({ gradoMin, gradoMax }, modalidad, escala) {
  const min = etiquetaGrado(gradoMin, modalidad, escala);
  const max = etiquetaGrado(gradoMax, modalidad, escala);
  return min === max ? min : `${min} a ${max}`;
}

function hoyIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function PanelRocodromo({ gym, muros, eventos, aforo }) {
  const [pendiente, startTransition] = useTransition();
  const [aviso, setAviso] = useState(null);
  const [filtro, setFiltro] = useState('todos');
  const [publicando, setPublicando] = useState(null);
  const [escala] = useEscala();
  const hayBloque = muros.some((m) => m.modalidad === 'boulder');

  // Most urgent first: walls being reset, then open walls by how little of their cycle is left.
  const conFrescura = useMemo(
    () => muros
      .map((m) => ({ ...m, frescura: frescura(m.ultimaRenovacion, m.diasRenovacion) }))
      .sort((a, b) => (
        (a.situacion === 'equipando' ? 0 : 1) - (b.situacion === 'equipando' ? 0 : 1)
        || a.frescura.ratio - b.frescura.ratio
        || a.nombre.localeCompare(b.nombre, 'es')
      )),
    [muros],
  );
  const enFiltro = {
    todos: () => true,
    equipando: (m) => m.situacion === 'equipando',
    pendiente: (m) => m.situacion === 'abierto' && m.frescura.nivel === 'pendiente',
  };
  const visibles = conFrescura.filter(enFiltro[filtro]);

  const resumen = useMemo(() => {
    const abiertos = conFrescura.filter((m) => m.situacion === 'abierto');
    const ultima = Math.min(...conFrescura.map((m) => m.frescura.dias ?? Infinity));
    return {
      abiertos: abiertos.length,
      equipando: conFrescura.length - abiertos.length,
      vias: abiertos.reduce((n, m) => n + m.vias, 0),
      ultima: Number.isFinite(ultima) ? ultima : null,
    };
  }, [conFrescura]);

  /** Runs a server action and reports the result in the status region. */
  function ejecutar(accion, exito) {
    startTransition(async () => {
      try {
        const resultado = await accion();
        setAviso(resultado.ok
          ? { tipo: 'ok', texto: exito }
          : { tipo: 'error', texto: ERRORES[resultado.error] ?? ERROR_GENERICO });
      } catch {
        setAviso({ tipo: 'error', texto: ERROR_GENERICO });
      }
    });
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Panel del rocódromo</p>
          <h1 className={styles.title}>{gym.nombre}</h1>
          <p className={styles.meta}>
            {gym.ciudad}
            {gym.modalidades.length > 0 && ` · ${gym.modalidades.map((m) => MODALIDADES[m] ?? m).join(', ')}`}
          </p>
        </div>
        <div className={styles.headerActions}>
          {hayBloque && <SelectorEscala />}
          {gym.tipo === 'demo' && <span className={styles.demoBadge}>Rocódromo de ejemplo</span>}
          <Link href={`/rocodromos/${gym.id}`} className={styles.linkButton}>
            Ver ficha pública <ExternalLink size={16} aria-hidden="true" />
          </Link>
        </div>
      </header>

      <dl className={styles.stats}>
        <div className={styles.stat}><dt>Muros abiertos</dt><dd>{resumen.abiertos}<span> de {conFrescura.length}</span></dd></div>
        <div className={styles.stat}><dt>Equipando</dt><dd>{resumen.equipando}</dd></div>
        <div className={styles.stat}><dt>Vías abiertas</dt><dd>{resumen.vias}</dd></div>
        <div className={styles.stat}><dt>Última renovación</dt><dd className={styles.statText}>{haceDias(resumen.ultima)}</dd></div>
      </dl>

      <div className={styles.layout}>
        {aforo && <div className={styles.areaAforo}><AforoCard aforo={aforo} /></div>}
        <section className={`${styles.card} ${styles.areaMuros}`} aria-labelledby="muros-titulo">
          <div className={styles.sectionHead}>
            <div>
              <h2 id="muros-titulo" className={styles.sectionTitle}>Muros</h2>
              <p className={styles.hint}>Empieza la renovación al desmontar un muro y publícala cuando estén las vías nuevas.</p>
            </div>
            <div className={styles.chips} role="group" aria-label="Filtrar muros">
              {FILTROS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={styles.chip}
                  aria-pressed={filtro === f.id}
                  onClick={() => setFiltro(f.id)}
                >
                  {f.texto} <span className={styles.chipCount}>{conFrescura.filter(enFiltro[f.id]).length}</span>
                </button>
              ))}
            </div>
          </div>

          {visibles.length === 0 ? (
            <p className={styles.empty}>Ningún muro en este filtro.</p>
          ) : (
            <ul className={styles.muros}>
              {visibles.map((m) => (
                <li key={m.id} className={`${styles.muro} ${m.situacion === 'equipando' ? styles.muroEquipando : ''}`}>
                  <div className={styles.muroInfo}>
                    <p className={styles.muroNombre}>
                      {m.nombre}
                      {m.zona && <span className={styles.muroZona}> · {m.zona}</span>}
                    </p>
                    <p className={styles.muroDetalle}>
                      <span className={styles.tipoMuro}>{TIPO_MURO[m.modalidad]}</span>
                      {m.vias === 0 ? 'Sin vías registradas' : `${m.vias} ${m.vias === 1 ? 'vía' : 'vías'}`}
                      {m.rango && ` · ${rangoTexto(m.rango, m.modalidad, escala)}`}
                      <span className={styles.dots} aria-hidden="true">
                        {m.colores.map((c) => <span key={c} className={styles.dot} style={{ background: c }} />)}
                      </span>
                    </p>
                  </div>

                  <div className={styles.frescura}>
                    {m.situacion === 'equipando' ? (
                      <span className={styles.equipando}>Equipando</span>
                    ) : (
                      <>
                        <div
                          className={styles.bar}
                          role="meter"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Math.round(m.frescura.ratio * 100)}
                          aria-valuetext={`Queda el ${Math.round(m.frescura.ratio * 100)} % del ciclo`}
                          aria-label={`Frescura de ${m.nombre}`}
                        >
                          <div className={`${styles.barFill} ${styles[m.frescura.nivel]}`} style={{ width: `${Math.max(4, m.frescura.ratio * 100)}%` }} />
                        </div>
                        <span className={styles.frescuraTexto}>
                          {m.frescura.nivel === 'pendiente' && <strong className={styles.tocaRenovar}>Toca renovar · </strong>}
                          Renovado {haceDias(m.frescura.dias)}
                          {m.diasRenovacion && ` · ciclo de ${m.diasRenovacion} ${m.diasRenovacion === 1 ? 'día' : 'días'}`}
                        </span>
                      </>
                    )}
                  </div>

                  <div className={styles.muroAcciones}>
                    {m.situacion === 'equipando' ? (
                      <>
                        <button type="button" className={styles.primary} onClick={() => setPublicando(m)} disabled={pendiente}>
                          <Check size={16} aria-hidden="true" /> Publicar vías nuevas
                        </button>
                        <button
                          type="button"
                          className={styles.ghost}
                          disabled={pendiente}
                          onClick={() => ejecutar(() => cancelarRenovacion(m.id), `${m.nombre} vuelve a estar abierto.`)}
                        >
                          <Undo2 size={16} aria-hidden="true" /> Cancelar
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className={styles.secondary}
                        disabled={pendiente}
                        onClick={() => ejecutar(() => empezarRenovacion(m.id), `${m.nombre} está en renovación.`)}
                      >
                        <RefreshCw size={16} aria-hidden="true" /> Renovar
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className={styles.areaEventos}>
          <EventosCard eventos={eventos} pendiente={pendiente} ejecutar={ejecutar} />
        </div>
      </div>

      {publicando && (
        <PublicarDialog
          muro={publicando}
          pendiente={pendiente}
          onClose={() => setPublicando(null)}
          onPublish={(vias) => {
            const nombre = publicando.nombre;
            setPublicando(null);
            ejecutar(() => publicarRenovacion(publicando.id, vias), `Renovación publicada: ${vias.length} vías nuevas en ${nombre}.`);
          }}
        />
      )}

      <div
        className={`${styles.toast} ${aviso ? styles[aviso.tipo] : ''}`}
        role={aviso?.tipo === 'error' ? 'alert' : 'status'}
        aria-live="polite"
      >
        {aviso && (
          <>
            <span>{aviso.texto}</span>
            <button type="button" className={styles.iconButton} onClick={() => setAviso(null)} aria-label="Cerrar aviso">
              <X size={16} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function AforoCard({ aforo }) {
  const porcentaje = Math.round((aforo.dentro / aforo.capacidad) * 100);
  return (
    <section className={styles.card} aria-labelledby="aforo-titulo">
      <h2 id="aforo-titulo" className={styles.sectionTitle}>
        <Users size={18} aria-hidden="true" /> Aforo estimado
      </h2>
      <p className={styles.aforoNumero}>
        {aforo.dentro}<span> de {aforo.capacidad} personas</span>
      </p>
      <div className={styles.bar} role="meter" aria-valuemin={0} aria-valuemax={aforo.capacidad} aria-valuenow={aforo.dentro} aria-label="Ocupación estimada">
        <div className={`${styles.barFill} ${styles[`aforo_${aforo.nivel}`]}`} style={{ width: `${Math.max(2, porcentaje)}%` }} />
      </div>
      <p className={styles.hint}>
        {NIVELES[aforo.nivel]}
        {aforo.hora ? ` · última lectura a las ${aforo.hora}:00` : ' · sin lecturas hoy'}
      </p>
      <p className={styles.footnote}>Datos de ejemplo: un torno simulado envía las entradas y salidas cada hora.</p>
    </section>
  );
}

const FORM_EVENTO = {
  titulo: '', categoria: '', fecha: '', horaInicio: '', horaFin: '', mensaje: '',
  nivel: 'todos', precio: '', plazas: '', inscripcion: '',
};

/** Form values as the server action expects them: numbers, and null for what was left empty. */
function eventoParaEnviar(form) {
  return {
    titulo: form.titulo,
    mensaje: form.mensaje,
    fecha: form.fecha,
    categoria: form.categoria,
    horaInicio: form.horaInicio || null,
    horaFin: form.horaFin || null,
    nivel: form.nivel || null,
    precio: form.precio === '' ? null : Number(form.precio),
    plazas: form.plazas === '' ? null : Number(form.plazas),
    inscripcion: form.inscripcion,
  };
}

function validarEvento(form) {
  const errores = {};
  if (form.titulo.trim().length < 3) errores.titulo = 'Escribe un título de al menos 3 letras.';
  if (!form.categoria) errores.categoria = 'Elige qué tipo de evento es.';
  if (!form.fecha) errores.fecha = 'Elige la fecha del evento.';
  if (form.horaFin && !form.horaInicio) errores.horaInicio = 'Pon también la hora de inicio.';
  if (form.horaFin && form.horaInicio && form.horaFin <= form.horaInicio) errores.horaFin = 'Tiene que acabar después de empezar.';
  if (!form.mensaje.trim()) errores.mensaje = 'Cuenta en una frase de qué va.';
  const precio = Number(form.precio);
  if (form.precio !== '' && (!Number.isFinite(precio) || precio < 0 || precio > 500)) errores.precio = 'Entre 0 y 500 €. Deja 0 si es gratis.';
  const plazas = Number(form.plazas);
  if (form.plazas !== '' && (!Number.isInteger(plazas) || plazas < 1 || plazas > 1000)) errores.plazas = 'Un número entero entre 1 y 1000.';
  return errores;
}

/** One labelled input with its help or error text, linked for screen readers. */
function Campo({ id, etiqueta, ayuda, error, children }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{etiqueta}</label>
      {children}
      {ayuda && !error && <p id={`${id}-ayuda`} className={styles.ayuda}>{ayuda}</p>}
      {error && <p id={`${id}-error`} className={styles.error}>{error}</p>}
    </div>
  );
}

function EventosCard({ eventos, pendiente, ejecutar }) {
  const formId = useId();
  const [form, setForm] = useState(FORM_EVENTO);
  const [errores, setErrores] = useState({});
  const [confirmando, setConfirmando] = useState(null);

  function cambiar(campo, valor) {
    setForm((f) => ({ ...f, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo]: undefined }));
  }

  // Props shared by every input: id, value, error state and the text that describes it.
  function props(campo, { ayuda = false } = {}) {
    const id = `${formId}-${campo}`;
    const descrito = errores[campo] ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined;
    return {
      id,
      value: form[campo],
      'aria-invalid': Boolean(errores[campo]),
      'aria-describedby': descrito,
      onChange: (e) => cambiar(campo, e.target.value),
    };
  }

  function enviar(event) {
    event.preventDefault();
    const nuevos = validarEvento(form);
    setErrores(nuevos);
    if (Object.keys(nuevos).length > 0) return;
    ejecutar(() => crearEvento(eventoParaEnviar(form)), 'Evento publicado.');
    setForm(FORM_EVENTO);
  }

  return (
    <section className={styles.card} aria-labelledby="eventos-titulo">
      <h2 id="eventos-titulo" className={styles.sectionTitle}>
        <CalendarPlus size={18} aria-hidden="true" /> Eventos
      </h2>

      <form className={styles.form} onSubmit={enviar} noValidate>
        <Campo id={`${formId}-titulo`} etiqueta="Título" error={errores.titulo}>
          <input {...props('titulo')} maxLength={120} placeholder="Liga de bloque: segunda prueba" />
        </Campo>

        <Campo id={`${formId}-categoria`} etiqueta="Tipo" error={errores.categoria}>
          <select {...props('categoria')}>
            <option value="">Elige uno</option>
            {Object.entries(CATEGORIAS).map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
          </select>
        </Campo>

        <Campo id={`${formId}-fecha`} etiqueta="Fecha" error={errores.fecha}>
          <input {...props('fecha')} type="date" min={hoyIso()} />
        </Campo>
        <div className={styles.fila}>
          <Campo id={`${formId}-horaInicio`} etiqueta="Empieza" error={errores.horaInicio}>
            <input {...props('horaInicio')} type="time" step={900} />
          </Campo>
          <Campo id={`${formId}-horaFin`} etiqueta="Acaba" error={errores.horaFin}>
            <input {...props('horaFin')} type="time" step={900} />
          </Campo>
        </div>

        <Campo id={`${formId}-mensaje`} etiqueta="Descripción" error={errores.mensaje}>
          <textarea {...props('mensaje')} rows={3} maxLength={1000}
            placeholder="30 bloques nuevos, puntuación por zonas y top. Categorías por nivel." />
        </Campo>

        <details className={styles.masDatos}>
          <summary>Más datos (opcional): nivel, precio, plazas, inscripción</summary>
          <div className={styles.masDatosCuerpo}>
            <Campo id={`${formId}-nivel`} etiqueta="Nivel">
              <select {...props('nivel')}>
                {Object.entries(NIVELES_EVENTO).map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
              </select>
            </Campo>
            <div className={styles.fila}>
              <Campo id={`${formId}-precio`} etiqueta="Precio (€)" ayuda="0 si es gratis." error={errores.precio}>
                <input {...props('precio', { ayuda: true })} type="number" inputMode="decimal" min={0} max={500} step={0.5} />
              </Campo>
              <Campo id={`${formId}-plazas`} etiqueta="Plazas" ayuda="Vacío: sin límite." error={errores.plazas}>
                <input {...props('plazas', { ayuda: true })} type="number" inputMode="numeric" min={1} max={1000} step={1} />
              </Campo>
            </div>
            <Campo id={`${formId}-inscripcion`} etiqueta="Cómo apuntarse">
              <input {...props('inscripcion')} maxLength={200} placeholder="En recepción, hasta completar plazas." />
            </Campo>
          </div>
        </details>

        <button type="submit" className={styles.primary} disabled={pendiente}>Publicar evento</button>
      </form>

      {eventos.length === 0 ? (
        <p className={styles.empty}>Aún no hay eventos. El primero aparecerá también en la portada.</p>
      ) : (
        <ul className={styles.eventos}>
          {eventos.map((e) => (
            <li key={e.id} className={styles.evento}>
              <div>
                <p className={styles.eventoTitulo}>{e.titulo}</p>
                <p className={styles.eventoFecha}>
                  {[
                    e.categoria ? CATEGORIAS[e.categoria] : null,
                    e.fechaEvento ? fechaLarga.format(new Date(e.fechaEvento)) : 'Aviso',
                    e.horaInicio,
                  ].filter(Boolean).join(' · ')}
                </p>
              </div>
              {confirmando === e.id ? (
                <div className={styles.confirm}>
                  <button
                    type="button"
                    className={styles.danger}
                    disabled={pendiente}
                    onClick={() => { setConfirmando(null); ejecutar(() => borrarAviso(e.id), 'Evento borrado.'); }}
                  >
                    Borrar
                  </button>
                  <button type="button" className={styles.ghost} onClick={() => setConfirmando(null)}>No</button>
                </div>
              ) : (
                <button type="button" className={styles.iconButton} onClick={() => setConfirmando(e.id)} aria-label={`Borrar ${e.titulo}`}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PublicarDialog({ muro, pendiente, onClose, onPublish }) {
  const ref = useRef(null);
  const tituloId = useId();
  const [escala] = useEscala();
  const iniciales = VIAS_INICIALES[muro.modalidad] ?? VIAS_INICIALES.boulder;
  const [vias, setVias] = useState(iniciales);
  // Values are always canonical grades; in V the labels are V grades and several Font grades
  // share one V grade, so a value without its own option shows as the option of its V grade.
  const opciones = opcionesGrado(muro.modalidad, escala);
  const valorSelect = (grado) => (opciones.some((o) => o.valor === grado)
    ? grado
    : opciones.find((o) => o.etiqueta === etiquetaGrado(grado, muro.modalidad, escala))?.valor ?? grado);

  // A native modal dialog traps focus, closes on Escape and returns focus when it closes.
  function montar(node) {
    ref.current = node;
    if (node && !node.open) node.showModal();
  }

  function cambiar(i, campo, valor) {
    setVias((lista) => lista.map((v, j) => (j === i ? { ...v, [campo]: valor } : v)));
  }

  function anadir() {
    setVias((lista) => {
      const ultima = lista.at(-1) ?? iniciales[0];
      const siguiente = COLORES[(COLORES.findIndex((c) => c.id === ultima.color) + 1) % COLORES.length].id;
      return [...lista, { grado: ultima.grado, color: siguiente }];
    });
  }

  return (
    <dialog ref={montar} className={styles.dialog} aria-labelledby={tituloId} onClose={onClose}>
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          if (vias.length > 0) onPublish(vias);
        }}
      >
        <div className={styles.dialogHead}>
          <h2 id={tituloId} className={styles.sectionTitle}>
            Publicar renovación · {muro.nombre} ({TIPO_MURO[muro.modalidad]?.toLowerCase()})
          </h2>
          <button type="button" className={styles.iconButton} onClick={() => ref.current?.close()} aria-label="Cerrar">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <p className={styles.hint}>
          {muro.vias > 0
            ? `Las ${muro.vias} vías actuales del muro se retiran y se sustituyen por estas.`
            : 'El muro no tiene vías registradas: estas serán las primeras.'}
          {' '}La renovación aparece en el Radar al momento.
        </p>

        <ol className={styles.viasLista}>
          {vias.map((v, i) => {
            const color = COLORES.find((c) => c.id === v.color);
            return (
              // Rows have no id of their own and only live while the dialog is open, so the index is the key.
              <li key={i} className={styles.viaFila}>
                <span className={styles.swatch} style={{ background: color.hex }} aria-hidden="true" />
                <label className={styles.srOnly} htmlFor={`${tituloId}-color-${i}`}>Color de la vía {i + 1}</label>
                <select id={`${tituloId}-color-${i}`} value={v.color} onChange={(e) => cambiar(i, 'color', e.target.value)}>
                  {COLORES.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
                <label className={styles.srOnly} htmlFor={`${tituloId}-grado-${i}`}>Grado de la vía {i + 1}</label>
                <select id={`${tituloId}-grado-${i}`} value={valorSelect(v.grado)} onChange={(e) => cambiar(i, 'grado', e.target.value)}>
                  {opciones.map((o) => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
                </select>
                <button
                  type="button"
                  className={styles.iconButton}
                  onClick={() => setVias((lista) => lista.filter((_, j) => j !== i))}
                  aria-label={`Quitar la vía ${i + 1}`}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>

        <button type="button" className={styles.ghost} onClick={anadir} disabled={vias.length >= 60}>
          <Plus size={16} aria-hidden="true" /> Añadir vía
        </button>

        <div className={styles.dialogFoot}>
          <button type="button" className={styles.secondary} onClick={() => ref.current?.close()}>Cancelar</button>
          <button type="submit" className={styles.primary} disabled={pendiente || vias.length === 0}>
            Publicar {vias.length} {vias.length === 1 ? 'vía' : 'vías'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
