// Example events of the two demo gyms. Every one is sample content: the demo gym itself is the
// "Ejemplo" mark (`tipo: 'demo'`), and each text ends saying so. Dates are relative to the day the
// script runs, so running it again moves them forward and the demo never shows past events.

const DIA_MS = 24 * 60 * 60 * 1000;

const PLANTILLAS = {
  'demo-norte': [
    { clave: 'liga', dias: 4, titulo: 'Liga de bloque: primera prueba', categoria: 'competicion', horaInicio: '19:00', horaFin: '22:00', nivel: 'todos', precio: 8, plazas: 40, inscripcion: 'En recepción o al llegar, hasta completar plazas.', mensaje: 'Primera de las cuatro pruebas de la liga de invierno. 30 bloques nuevos con puntuación por zonas y top; categorías por nivel, así que cuenta para todos.' },
    { clave: 'curso-iniciacion', dias: 6, titulo: 'Curso de iniciación al bloque', categoria: 'curso', horaInicio: '18:00', horaFin: '20:00', nivel: 'iniciacion', precio: 25, plazas: 10, inscripcion: 'En recepción. Incluye pies de gato y magnesio.', mensaje: 'Dos horas con monitor para empezar con buen pie: cómo caer, cómo leer un bloque y cómo usar los pies. Grupos pequeños.' },
    { clave: 'quedada-jueves', dias: 9, titulo: 'Quedada de los jueves', categoria: 'quedada', horaInicio: '19:30', horaFin: '21:30', nivel: 'todos', precio: 0, plazas: null, inscripcion: 'Sin inscripción: ven directamente.', mensaje: 'Para escalar en grupo y conocer gente. Proponemos un circuito de bloques por colores y cada uno va a su ritmo.' },
    { clave: 'apertura-h', dias: 13, titulo: 'Apertura del Sector H', categoria: 'apertura', horaInicio: '18:00', horaFin: '21:00', nivel: 'todos', precio: 0, plazas: null, inscripcion: 'Sin inscripción.', mensaje: 'Estrenamos el desplome del Sector H con 25 bloques nuevos. Los equipadores estarán en sala para contar los bloques.' },
    { clave: 'taller-pies', dias: 18, titulo: 'Taller de técnica de pies', categoria: 'curso', horaInicio: '11:00', horaFin: '13:00', nivel: 'intermedio', precio: 15, plazas: 12, inscripcion: 'En recepción.', mensaje: 'Para quien ya escala 5+ o 6A y se estanca: precisión, talones y puntas en regletas y volúmenes.' },
  ],
  'demo-sur': [
    { clave: 'liga', dias: 5, titulo: 'Liga de bloque: primera prueba', categoria: 'competicion', horaInicio: '18:30', horaFin: '21:30', nivel: 'todos', precio: 8, plazas: 35, inscripcion: 'En recepción o al llegar, hasta completar plazas.', mensaje: 'Arranca la liga de bloque de la temporada. 25 bloques por niveles y final abierta para los seis mejores de cada categoría.' },
    { clave: 'curso-autoseguro', dias: 7, titulo: 'Curso de aseguramiento en cuerda', categoria: 'curso', horaInicio: '17:30', horaFin: '20:30', nivel: 'iniciacion', precio: 40, plazas: 8, inscripcion: 'En recepción. Arnés y cuerda incluidos.', mensaje: 'Aprende a encordarte y a asegurar con seguridad en top rope y de primero. Al terminar puedes escalar en cuerda por tu cuenta.' },
    { clave: 'maraton', dias: 11, titulo: 'Maratón de vías: 24 vías en 4 horas', categoria: 'competicion', horaInicio: '10:00', horaFin: '14:00', nivel: 'intermedio', precio: 10, plazas: 30, inscripcion: 'En recepción, por parejas.', mensaje: 'Por parejas: sumad el mayor número de vías encadenadas en cuatro horas. Cada vía puntúa según su grado.' },
    { clave: 'quedada-cuerda', dias: 14, titulo: 'Quedada de cuerda: busca compañero', categoria: 'quedada', horaInicio: '19:00', horaFin: '21:00', nivel: 'todos', precio: 0, plazas: null, inscripcion: 'Sin inscripción: ven directamente.', mensaje: '¿No tienes con quién escalar en cuerda? Ven y te juntamos con alguien de tu nivel.' },
    { clave: 'apertura-b', dias: 20, titulo: 'Apertura de vías nuevas en el Sector B', categoria: 'apertura', horaInicio: '18:00', horaFin: '21:00', nivel: 'todos', precio: 0, plazas: null, inscripcion: 'Sin inscripción.', mensaje: 'Abrimos 12 vías nuevas del 5b al 7b en el Sector B. Habrá cuerdas montadas para probarlas.' },
  ],
};

export const GIMNASIOS_CON_EVENTOS = Object.keys(PLANTILLAS);

/**
 * The example events of one demo gym, as Firestore documents with plain Dates.
 * `hoy` is the day in Madrid, "YYYY-MM-DD".
 */
export function eventosDeEjemplo(gymId, hoy, ahora = new Date()) {
  const base = Date.parse(`${hoy}T11:00:00Z`);
  return (PLANTILLAS[gymId] ?? []).map(({ clave, dias, mensaje, ...detalles }) => ({
    id: `${gymId}-${clave}`,
    data: {
      ...detalles,
      mensaje: `${mensaje} Evento de ejemplo.`,
      tipo: 'evento',
      // Midday UTC holds the day, as crearEvento does; the times are local to the gym.
      fechaEvento: new Date(base + dias * DIA_MS),
      publicarDesde: new Date(ahora.getTime() - DIA_MS),
      caducaEn: new Date(base + (dias + 1) * DIA_MS),
      estado: 'publicado',
    },
  }));
}
