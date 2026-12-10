import { z } from 'zod';
import { MODALIDADES_MURO, esCanonico } from '../grados.js';

// The data model of docs/design.md §4. These schemas are the single source of field names:
// the migration, the server actions and the client hooks all use them. firestore.rules repeats
// the same limits, and tests/rules checks both agree.

export const LIMITS = {
  nombre: 60,
  bio: 280,
  mensaje: 1000,
  titulo: 120,
  corto: 80,
  direccion: 160,
  url: 500,
  grado: 10,
  inscripcion: 200,
};

/** Firestore Timestamp, Date or serverTimestamp() sentinel, depending on who writes. */
const fecha = z.any().refine((value) => value != null, 'required');
const texto = (max) => z.string().trim().min(1).max(max);
const opcional = (max) => z.string().trim().max(max).nullable().optional();
const url = z.string().url().max(LIMITS.url);
const colorHex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const contador = z.number().int().min(0).max(100000);

export const MODALIDADES = ['boulder', 'deportiva', 'autobelay'];
export const ESTADO_CONTENIDO = z.enum(['borrador', 'publicado']);

// ---------- Users ----------

export const usuario = z.object({
  nombre: texto(LIMITS.nombre),
  bio: opcional(LIMITS.bio),
  fotoPerfil: opcional(LIMITS.url),
  gradoMax: opcional(LIMITS.grado),
  nivelEscalada: opcional(LIMITS.corto),
  modalidadFavorita: opcional(LIMITS.corto),
  rocodromoHabitual: opcional(LIMITS.corto),
  ubicacion: opcional(LIMITS.corto),
  // Private by default. What other climbers see is the copy in `perfiles/{uid}` (perfilPublico).
  esPrivado: z.boolean().default(true),
  creadoEn: fecha,
});

/** Fields only the server writes. Mirrors for display; permissions come from custom claims. */
export const USUARIO_SERVER_FIELDS = ['rol', 'adminRocoId', 'bloqueado'];
/** Fields the owner may change after creating the profile. */
export const USUARIO_EDITABLE_FIELDS = [
  'nombre', 'bio', 'fotoPerfil', 'gradoMax', 'nivelEscalada',
  'modalidadFavorita', 'rocodromoHabitual', 'ubicacion', 'esPrivado',
];

export const ascension = z.object({
  rocodromoId: z.string().nullable(),
  viaId: z.string().nullable(),
  viaNombre: texto(LIMITS.corto),
  grado: texto(LIMITS.grado),
  modalidad: z.enum(['deportiva', 'boulder']).nullable(),
  estilo: z.enum(['a_vista', 'flash', 'encadenada', 'pegues']).nullable(),
  intentos: z.number().int().min(1).max(999).nullable(),
  fecha,
});

/** What the climber types when logging or editing a climb (lib/actions/escalador.js). */
export const ascensionEntrada = z.object({
  rocodromoId: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/).nullable(),
  viaId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/).nullable(),
  viaNombre: texto(LIMITS.corto),
  grado: texto(LIMITS.grado),
  modalidad: z.enum(['deportiva', 'boulder']),
  estilo: z.enum(['a_vista', 'flash', 'encadenada', 'pegues']),
  intentos: z.number().int().min(1).max(999).nullable(),
  // Calendar day, AAAA-MM-DD. The action stores it at noon UTC and refuses the future.
  dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const MODALIDADES_FAVORITAS = ['boulder', 'deportiva', 'ambas'];

/** Profile fields the climber edits; the public ones are copied to `perfiles/{uid}`. */
export const perfilEntrada = z.object({
  nombre: texto(LIMITS.nombre),
  bio: opcional(LIMITS.bio),
  ubicacion: opcional(LIMITS.corto),
  rocodromoHabitual: opcional(LIMITS.corto),
  modalidadFavorita: z.enum(MODALIDADES_FAVORITAS).nullable(),
  esPrivado: z.boolean(),
});

const nivelModalidad = z.object({
  grado: z.string().max(LIMITS.grado),
  media: z.number(),
  mejor: z.string().max(LIMITS.grado),
  contadas: contador,
  encadenes: contador,
}).nullable();

/**
 * Public profile, `perfiles/{uid}`: only what other climbers may see. A Firestore read returns the
 * whole document, so private and server fields stay in `usuarios/{uid}` and never come here.
 * Written by the server only.
 */
export const perfilPublico = z.object({
  nombre: texto(LIMITS.nombre),
  nombreBusqueda: z.string().max(LIMITS.nombre),
  bio: opcional(LIMITS.bio),
  ubicacion: opcional(LIMITS.corto),
  rocodromoHabitual: opcional(LIMITS.corto),
  modalidadFavorita: z.enum(MODALIDADES_FAVORITAS).nullable(),
  esPrivado: z.boolean(),
  nivel: z.object({ boulder: nivelModalidad, deportiva: nivelModalidad }),
  totalAscensiones: contador,
  actualizadoEn: fecha,
});

/** `usuarios/{uid}/seguidores/{otro}` and its mirror `usuarios/{otro}/siguiendo/{uid}`. */
export const seguimiento = z.object({
  estado: z.enum(['pendiente', 'aceptado']),
  desde: fecha,
});

// ---------- Gyms ----------

/** Fields a directory gym (a real business) must not carry: they would be invented by us. */
export const SOLO_DEMO = ['servicios', 'horario', 'imagenUrl', 'aforoCapacidad'];

/**
 * Cover photo with its credit. Every photo comes from a free-licence source, so author, licence
 * and source page are required. `ilustrativa` means "a climbing gym, not this one".
 */
export const fotoRocodromo = z.object({
  url: url.refine((u) => u.startsWith('https://'), 'https only'),
  // 640 px copy for cards and thumbnails; optional so photos uploaded before it stay valid.
  urlPequena: url.refine((u) => u.startsWith('https://'), 'https only').optional(),
  autor: texto(LIMITS.direccion),
  licencia: texto(LIMITS.corto),
  licenciaUrl: url.nullable(),
  fuenteUrl: url,
  ilustrativa: z.boolean(),
});

export const rocodromo = z
  .object({
    tipo: z.enum(['directorio', 'demo']),
    nombre: texto(LIMITS.nombre),
    slug: z.string().regex(/^[a-z0-9-]+$/).max(LIMITS.corto),
    ciudad: texto(LIMITS.corto),
    provincia: opcional(LIMITS.corto),
    direccion: opcional(LIMITS.direccion),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    web: url.nullable(),
    modalidades: z.array(z.enum(MODALIDADES)).max(MODALIDADES.length),
    // Where the directory facts were checked, and when.
    fuente: url.nullable(),
    verificadoEn: fecha.nullable(),
    servicios: z.array(texto(LIMITS.corto)).max(20).default([]),
    horario: opcional(LIMITS.direccion),
    imagenUrl: opcional(LIMITS.url),
    foto: fotoRocodromo.nullable().default(null),
    aforoCapacidad: z.number().int().min(1).max(2000).nullable().default(null),
    estado: ESTADO_CONTENIDO,
    actualizadoPor: z.string().nullable(),
    actualizadoEn: fecha,
  })
  .superRefine((gym, ctx) => {
    if (gym.tipo !== 'directorio') return;
    if (!gym.fuente) {
      ctx.addIssue({ code: 'custom', path: ['fuente'], message: 'a directory gym needs the source of its facts' });
    }
    // We hold no photos of real gyms: a directory gym may only show a labelled generic one.
    if (gym.foto && !gym.foto.ilustrativa) {
      ctx.addIssue({ code: 'custom', path: ['foto', 'ilustrativa'], message: 'a directory gym photo must be illustrative' });
    }
    for (const field of SOLO_DEMO) {
      const value = gym[field];
      const empty = value == null || (Array.isArray(value) && value.length === 0);
      if (!empty) {
        ctx.addIssue({ code: 'custom', path: [field], message: 'only demo gyms may carry this field' });
      }
    }
  });

export const sector = z.object({
  nombre: texto(LIMITS.corto),
  zona: opcional(LIMITS.corto),
  // Decides the scale of every grade on the wall (lib/grados.js).
  modalidad: z.enum(MODALIDADES_MURO),
  gradoPredominante: opcional(LIMITS.grado),
  // The gym's reset cycle in days, used for the freshness bar.
  diasRenovacion: z.number().int().min(1).max(3650).nullable(),
  // Whether the wall is open or being reset; `estado` is the CMS publishing state.
  situacion: z.enum(['abierto', 'equipando']),
  ultimaRenovacion: fecha.nullable(),
  orden: z.number().int().min(0),
  estado: ESTADO_CONTENIDO,
});

export const via = z
  .object({
    nombre: texto(LIMITS.corto),
    // Canonical grade: Fontainebleau on boulder walls, French on rope walls. Copied from the wall.
    grado: texto(LIMITS.grado),
    modalidad: z.enum(MODALIDADES_MURO),
    colorNombre: opcional(LIMITS.corto),
    colorHex: colorHex.nullable(),
    sectorId: z.string().min(1),
    fechaApertura: fecha,
    estado: ESTADO_CONTENIDO,
  })
  .refine((v) => esCanonico(v.grado, v.modalidad), { path: ['grado'], message: 'grade not in the wall scale' });

export const CATEGORIAS_EVENTO = ['competicion', 'curso', 'quedada', 'apertura', 'otro'];
export const NIVELES_EVENTO = ['todos', 'iniciacion', 'intermedio', 'avanzado'];
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

// Event details are optional so plain notices and the events posted before them stay valid.
// Times are local to the gym (Europe/Madrid); `fechaEvento` holds only the day.
export const aviso = z
  .object({
    titulo: texto(LIMITS.titulo),
    mensaje: texto(LIMITS.mensaje),
    tipo: z.enum(['informativo', 'evento', 'alerta']),
    fechaEvento: fecha.nullable(),
    publicarDesde: fecha,
    caducaEn: fecha.nullable(),
    estado: ESTADO_CONTENIDO,
    categoria: z.enum(CATEGORIAS_EVENTO).nullable().optional(),
    horaInicio: hora.nullable().optional(),
    horaFin: hora.nullable().optional(),
    nivel: z.enum(NIVELES_EVENTO).nullable().optional(),
    // Euros; 0 is free.
    precio: z.number().min(0).max(500).nullable().optional(),
    plazas: z.number().int().min(1).max(1000).nullable().optional(),
    inscripcion: opcional(LIMITS.inscripcion),
  })
  .refine((a) => !a.horaInicio || !a.horaFin || a.horaFin > a.horaInicio, {
    path: ['horaFin'], message: 'ends before it starts',
  });

/** One published reset. Append-only; names are copied as they were when it was published. */
export const renovacion = z.object({
  sectorId: z.string().min(1),
  sectorNombre: texto(LIMITS.corto),
  rocodromoNombre: texto(LIMITS.nombre),
  ciudad: texto(LIMITS.corto),
  modalidad: z.enum(['deportiva', 'boulder']).nullable(),
  fecha,
  viasNuevas: z.number().int().min(1).max(500),
  gradoMin: texto(LIMITS.grado),
  gradoMax: texto(LIMITS.grado),
  colores: z.array(colorHex).max(30),
  publicadaPor: z.string().min(1),
});

// ---------- Estimated occupancy (design §5.4) ----------

/** Bucket key for an hour, "00" to "23". */
export const horaClave = z.string().regex(/^([01]\d|2[0-3])$/);
/** Day document id, AAAA-MM-DD in Europe/Madrid. */
export const diaClave = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const aforoHora = z.object({
  entradas: contador,
  salidas: contador,
  dentro: contador,
});

export const aforoDia = z.object({
  fecha: diaClave,
  capacidad: z.number().int().min(1).max(2000),
  fuente: z.enum(['simulado', 'torno']),
  horas: z.record(horaClave, aforoHora),
  actualizadoEn: fecha,
});

export const aforoResumen = z.object({
  // "d-HH": d is the ISO weekday 1 (Monday) to 7, HH the hour.
  media: z.record(z.string().regex(/^[1-7]-([01]\d|2[0-3])$/), z.number().min(0)),
  diasMuestra: z.number().int().min(0).max(366),
  fuente: z.enum(['simulado', 'torno']),
  calculadoEn: fecha,
});

/**
 * Body of POST /api/aforo: the counts of one or more past hours for one or more gyms. The
 * simulator sends today so far (two gyms, at most 25 hours each), hence the limit of 60.
 */
export const aforoLectura = z.object({
  lecturas: z
    .array(
      z.object({
        rocodromoId: z.string().regex(/^[a-z0-9-]+$/).max(LIMITS.corto),
        // Start of the hour, ISO 8601 with offset, e.g. 2026-12-08T18:00:00+01:00.
        hora: z.string().datetime({ offset: true }),
        entradas: z.number().int().min(0).max(1000),
        salidas: z.number().int().min(0).max(1000),
      }),
    )
    .min(1)
    .max(60),
});
